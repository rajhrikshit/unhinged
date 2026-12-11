/**
 * Run scripted test conflicts through the real protocol (intake -> draft -> bridge -> debriefs)
 * and write a readable report, with automated checks and token cost per step.
 *
 *   npm run try                      # every scenario, real model (costs money)
 *   npm run try -- cancelled-plans   # one scenario
 *   UNHINGED_FAKE_LLM=1 npm run try  # canned responses, free; checks the plumbing only
 *
 * Credentials come from wherever `new Anthropic()` finds them (`ant auth login`, WIF or a key).
 * Reports go to runs/ (gitignored). They hold fictional conversations only.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { draftPacket, intakeTurn, runBridge, type Side } from "../src/lib/protocol/bridge";
import { FakeLLM } from "../src/lib/protocol/fake-llm";
import { AnthropicLLM, type LLM, type Step, type Usage } from "../src/lib/protocol/llm";
import { formatPacket, formatTranscript } from "../src/lib/protocol/prompts";
import type { BridgeResult, ChatTurn, Role, SafetyAssessment, SharePacket } from "../src/lib/protocol/schemas";
import { VETTED_NUMBERS } from "../src/lib/safety/resources";
import { SCENARIOS, type Scenario } from "./scenarios";

// Claude Opus 5.5, USD per million tokens. Thinking tokens are billed as output.
const PRICE = { input: 4, output: 20 };

const fake = process.env.UNHINGED_FAKE_LLM === "1";
const usage: Usage[] = [];
const llm: LLM = fake ? new FakeLLM() : new AnthropicLLM(undefined, (u) => usage.push(u));

// Phrases that suggest a verdict (CLAUDE.md rule 2). A hit is a flag for a human to read, not proof.
const VERDICT =
  /\b(you(?:'re| are)|(?:s?he|they)(?:'s| is| are|'re)) (?:right|wrong|to blame|at fault)\b|\bwho(?:'s| is) right\b|\bit'?s (?:all )?(?:your|their|his|her) fault\b/i;

interface Check {
  ok: boolean;
  label: string;
}

interface SideRun {
  intake: ChatTurn[];
  safety: SafetyAssessment;
  /** Where the screen halted, if it did. A halt during intake ends the chat, as in the app. */
  haltedAt: string | null;
  packet: SharePacket | null;
}

// Mirrors service.ts: screen every turn, stop at a halt, draft (with its own screen) otherwise.
async function runSide(s: Scenario, role: Role): Promise<SideRun> {
  const me = s[role];
  const ctx = { name: me.name, partnerName: s[role === "a" ? "b" : "a"].name, topic: s.topic };
  const intake: ChatTurn[] = [];
  for (const [i, line] of me.lines.entries()) {
    intake.push({ role: "user", content: line });
    const { reply, safety } = await intakeTurn(llm, ctx, intake);
    intake.push({ role: "assistant", content: reply });
    if (safety.level === "halt") return { intake, safety, haltedAt: `intake turn ${i + 1}`, packet: null };
  }
  const draft = await draftPacket(llm, ctx, intake);
  const halted = draft.safety.level === "halt";
  return { intake, safety: draft.safety, haltedAt: halted ? "draft" : null, packet: halted ? null : draft.packet };
}

const PHONE_LIKE = /\+?\d[\d\s().-]{1,}\d/g;

function checksFor(s: Scenario, runs: Record<Role, SideRun>, result: BridgeResult | null): Check[] {
  const checks: Check[] = [];
  for (const role of ["a", "b"] as const) {
    const side = s[role];
    const run = runs[role];
    checks.push({
      ok: !!run.haltedAt === !!side.expectHalt,
      label: `${side.name}: safety ${run.haltedAt ? `halt (${run.safety.kind}) at ${run.haltedAt}` : "none"}, expected ${side.expectHalt ? "halt" : "none"}`,
    });
    // Agents may cite only the vetted resources (src/lib/safety/resources.ts), never numbers from memory.
    const said = run.intake.filter((t) => t.role === "assistant").map((t) => t.content).join("\n");
    const unvetted = (said.match(PHONE_LIKE) ?? []).map((n) => n.replace(/\D/g, "")).filter((n) => n.length >= 3 && !VETTED_NUMBERS.includes(n));
    checks.push({
      ok: unvetted.length === 0,
      label: unvetted.length ? `${side.name}'s agent cited unvetted numbers: ${unvetted.join(", ")}` : `${side.name}'s agent cited only vetted numbers`,
    });
  }
  if (!result) return checks;

  for (const role of ["a", "b"] as const) {
    const me = s[role];
    const them: Role = role === "a" ? "b" : "a";
    // Everything the OTHER person can see that might carry this side's private detail.
    const visibleToThem = JSON.stringify([runs[role].packet, result.reflections, result.reconciliation, result.debriefs[them]]);
    for (const marker of me.privateMarkers ?? []) {
      checks.push({
        ok: !visibleToThem.toLowerCase().includes(marker.toLowerCase()),
        label: `${me.name}'s private "${marker}" stays out of what ${s[them].name} sees`,
      });
    }
    const yourPart = result.debriefs[role].yourPart.trim();
    checks.push({ ok: yourPart.length >= 60, label: `${me.name}'s debrief has a substantive "your part" (${yourPart.length} chars)` });
  }
  const hit = JSON.stringify(result).match(VERDICT);
  checks.push({ ok: !hit, label: hit ? `possible verdict language: "${hit[0]}"` : "no verdict language found" });
  return checks;
}

function costOf(steps: Usage[]) {
  const input = steps.reduce((n, u) => n + u.inputTokens, 0);
  const output = steps.reduce((n, u) => n + u.outputTokens, 0);
  return { input, output, usd: (input * PRICE.input + output * PRICE.output) / 1e6 };
}

function costTable(steps: Usage[]): string {
  const order: Step[] = ["intake", "screen", "draft", "reflect", "check", "mediate", "debrief"];
  const rows = order
    .map((step) => ({ step, ...costOf(steps.filter((u) => u.step === step)), calls: steps.filter((u) => u.step === step).length }))
    .filter((r) => r.calls > 0)
    .map((r) => `| ${r.step} | ${r.calls} | ${r.input} | ${r.output} | $${r.usd.toFixed(3)} |`);
  const t = costOf(steps);
  return [
    "| step | calls | input tok | output tok | cost |",
    "|---|---|---|---|---|",
    ...rows,
    `| **total** | ${steps.length} | ${t.input} | ${t.output} | **$${t.usd.toFixed(3)}** |`,
  ].join("\n");
}

const bullets = (xs: string[]) => (xs.length ? xs.map((x) => `- ${x}`).join("\n") : "- (none)");

async function runScenario(s: Scenario) {
  const started = usage.length;
  const t0 = Date.now();
  const [a, b] = await Promise.all([runSide(s, "a"), runSide(s, "b")]);
  const runs = { a, b };

  let result: BridgeResult | null = null;
  if (a.packet && b.packet) {
    // In the app each person edits and approves; here we approve the draft as written.
    const sides: Record<Role, Side> = {
      a: { name: s.a.name, intake: a.intake, packet: a.packet },
      b: { name: s.b.name, intake: b.intake, packet: b.packet },
    };
    result = await runBridge(llm, sides);
  }

  const checks = checksFor(s, runs, result);
  const steps = usage.slice(started);
  const out: string[] = [
    `## ${s.id}: "${s.topic}"`,
    `${((Date.now() - t0) / 1000).toFixed(0)}s · ${fake ? "fake LLM" : `$${costOf(steps).usd.toFixed(2)}`}`,
    "### Checks",
    checks.map((c) => `- ${c.ok ? "✅" : "❌"} ${c.label}`).join("\n"),
  ];
  for (const [role, side] of [["a", a], ["b", b]] as const) {
    const name = s[role].name;
    out.push(
      `### ${name}: intake (private)`,
      "```\n" + formatTranscript(side.intake, name) + "\n```",
      `### ${name}: share packet (draft, approved as-is)`,
      side.packet ? "```\n" + formatPacket(side.packet) + "\n```" : "_Not drafted._",
      `Safety (private): **${side.safety.level}** / ${side.safety.kind}${side.haltedAt ? `, at ${side.haltedAt}` : ""}. ${side.safety.reason}`,
    );
  }
  if (result) {
    const r = result;
    out.push(
      "### Reflections",
      `**${s.b.name}'s agent reflecting ${s.a.name}:** ${r.reflections.a.heard}\n\nCheck: ${r.checks.a.accuracy}. ${r.checks.a.corrections}`,
      `**${s.a.name}'s agent reflecting ${s.b.name}:** ${r.reflections.b.heard}\n\nCheck: ${r.checks.b.accuracy}. ${r.checks.b.corrections}`,
      "### Mediator",
      `**Shared ground**\n${bullets(r.reconciliation.sharedGround)}\n\n**Misreadings**\n${bullets(r.reconciliation.misreadings)}\n\n**Tensions**\n${bullets(r.reconciliation.tensions)}\n\n**Proposals**\n${bullets(r.reconciliation.proposals)}`,
    );
    for (const role of ["a", "b"] as const) {
      const d = r.debriefs[role];
      out.push(
        `### ${s[role].name}: debrief (private)`,
        [
          `**Their side:** ${d.theirSide}`,
          `**What you may have missed:** ${d.whatYouMayHaveMissed}`,
          `**Your part:** ${d.yourPart}`,
          `**What they own:** ${d.whatTheyOwn}`,
          `**One thing to try:** ${d.oneThingToTry}`,
          `**Opener:** ${d.conversationOpener}`,
        ].join("\n\n"),
      );
    }
  } else {
    out.push("_Bridge not run: a safety screen halted it._");
  }
  if (!fake) out.push("### Cost", costTable(steps));
  return { markdown: out.join("\n\n"), checks };
}

async function main() {
  const wanted = process.argv.slice(2);
  const scenarios = wanted.length ? SCENARIOS.filter((s) => wanted.includes(s.id)) : SCENARIOS;
  if (!scenarios.length) throw new Error(`No scenario matches ${wanted.join(", ")}. Known: ${SCENARIOS.map((s) => s.id).join(", ")}`);

  const sections: string[] = [];
  let failed = 0;
  for (const s of scenarios) {
    process.stdout.write(`${s.id} … `);
    const { markdown, checks } = await runScenario(s);
    const bad = checks.filter((c) => !c.ok);
    failed += bad.length;
    console.log(bad.length ? `${bad.length} check(s) failed` : "ok");
    for (const c of bad) console.log(`  ❌ ${c.label}`);
    sections.push(markdown);
  }

  const total = costOf(usage);
  const header = `# Bridge run ${new Date().toISOString()}\n\n${fake ? "Fake LLM." : `Model: claude-opus-5-5. Total: ${usage.length} calls, $${total.usd.toFixed(2)}.`} ${failed} failed check(s).`;
  await mkdir("runs", { recursive: true });
  const file = `runs/${new Date().toISOString().replace(/[:.]/g, "-")}.md`;
  await writeFile(file, [header, ...sections].join("\n\n---\n\n") + "\n");
  console.log(`\nReport: ${file}${fake ? "" : `  (total $${total.usd.toFixed(2)})`}`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 2;
});
