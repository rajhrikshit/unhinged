import { describe, expect, it } from "vitest";
import { resourcesForPrompt, VETTED_NUMBERS } from "../safety/resources";
import { intakeTurn, runBridge, type Side } from "./bridge";
import { FakeLLM } from "./fake-llm";
import { intakeSystem } from "./prompts";
import type { SharePacket } from "./schemas";

const packet = (who: string): SharePacket => ({
  whatHappened: `${who} approved: plans changed late`,
  feelings: ["hurt"],
  needs: ["predictability"],
  request: `${who} approved request`,
  myPart: `${who} approved my part`,
  anythingElse: "",
});

// Secrets that appear ONLY in each side's private intake.
const SECRET_A = "SECRET-A-never-cross-7f3";
const SECRET_B = "SECRET-B-never-cross-9k1";

const sides: Record<"a" | "b", Side> = {
  a: {
    name: "Asha",
    intake: [
      { role: "user", content: `Private: ${SECRET_A}` },
      { role: "assistant", content: "Thank you for telling me." },
    ],
    packet: packet("Asha"),
  },
  b: {
    name: "Ben",
    intake: [
      { role: "user", content: `Private: ${SECRET_B}` },
      { role: "assistant", content: "That sounds hard." },
    ],
    packet: packet("Ben"),
  },
};

describe("runBridge privacy firewall", () => {
  it("never sends a participant's intake to any step except their own debrief", async () => {
    const llm = new FakeLLM();
    await runBridge(llm, sides);

    for (const call of llm.calls) {
      const text = call.system + call.input;
      const hasA = text.includes(SECRET_A);
      const hasB = text.includes(SECRET_B);

      if (call.step !== "debrief") {
        expect(hasA, `${call.step} leaked A's intake`).toBe(false);
        expect(hasB, `${call.step} leaked B's intake`).toBe(false);
      } else {
        // Each debrief may see exactly one side's intake: its owner's.
        expect(hasA && hasB, "a debrief saw both intakes").toBe(false);
        expect(hasA || hasB, "a debrief saw no intake").toBe(true);
      }
    }
  });

  it("gives each debrief only its owner's intake", async () => {
    const llm = new FakeLLM();
    await runBridge(llm, sides);
    const debriefs = llm.calls.filter((c) => c.step === "debrief");
    expect(debriefs).toHaveLength(2);
    const forAsha = debriefs.find((c) => c.system.includes("You are Asha's personal agent"))!;
    const forBen = debriefs.find((c) => c.system.includes("You are Ben's personal agent"))!;
    expect(forAsha.input).toContain(SECRET_A);
    expect(forAsha.input).not.toContain(SECRET_B);
    expect(forBen.input).toContain(SECRET_B);
    expect(forBen.input).not.toContain(SECRET_A);
  });

  it("only uses approved packets in cross-bridge steps", async () => {
    const llm = new FakeLLM();
    await runBridge(llm, sides);
    const reflectOfAsha = llm.calls.find((c) => c.step === "reflect" && c.input.includes("Asha approved"));
    expect(reflectOfAsha).toBeDefined();
    expect(reflectOfAsha!.input).not.toContain("Ben approved");
  });
});

describe("runBridge output", () => {
  it("produces a debrief with a non-empty 'your part' for both sides", async () => {
    const result = await runBridge(new FakeLLM(), sides);
    expect(result.debriefs.a.yourPart.trim()).not.toBe("");
    expect(result.debriefs.b.yourPart.trim()).not.toBe("");
  });

  it("makes the expected calls: 2 reflect, 2 check, 1 mediate, 2 debrief", async () => {
    const llm = new FakeLLM();
    await runBridge(llm, sides);
    const count = (s: string) => llm.calls.filter((c) => c.step === s).length;
    expect([count("reflect"), count("check"), count("mediate"), count("debrief")]).toEqual([2, 2, 1, 2]);
  });
});

describe("intake safety screen", () => {
  const ctx = { name: "Asha", partnerName: "Ben", topic: "plans" };

  it("screens every turn alongside the reply, over that person's own conversation", async () => {
    const llm = new FakeLLM({ screen: { level: "halt", kind: "at_risk", reason: "afraid" } });
    const { reply, safety } = await intakeTurn(llm, ctx, sides.a.intake);
    expect(reply).toBeTruthy();
    expect(safety.level).toBe("halt");
    expect(llm.calls.map((c) => c.step).sort()).toEqual(["intake", "screen"]);
    const screen = llm.calls.find((c) => c.step === "screen")!;
    expect(screen.input).toContain(SECRET_A);
    expect(screen.input).not.toContain(SECRET_B);
  });

  it("gives the intake agent only vetted crisis numbers", () => {
    const prompt = intakeSystem(ctx);
    for (const n of VETTED_NUMBERS) expect(prompt.replace(/\D/g, "")).toContain(n);
    const numbers = resourcesForPrompt().match(/\d[\d-]*\d|\d/g) ?? [];
    for (const n of numbers) expect(VETTED_NUMBERS).toContain(n.replace(/\D/g, ""));
  });
});
