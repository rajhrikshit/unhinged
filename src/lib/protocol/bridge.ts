/**
 * The bridge protocol. Pure orchestration over an injected LLM, with no DB or HTTP here.
 *
 * Privacy firewall (CLAUDE.md rule 1): every step whose output crosses to the other person
 * (reflect, check, mediate) is built ONLY from approved packets and earlier cross-bridge text.
 * A participant's raw intake appears in exactly two places, both private to them: their own
 * intake/draft step, and their own debrief.
 */
import type { LLM } from "./llm";
import * as P from "./prompts";
import {
  type BridgeResult,
  type ChatTurn,
  type Role,
  type SharePacket,
  DebriefSchema,
  DraftResultSchema,
  ReconciliationSchema,
  ReflectionCheckSchema,
  ReflectionSchema,
  SafetyAssessmentSchema,
  otherRole,
} from "./schemas";

export interface Side {
  name: string;
  intake: ChatTurn[]; // PRIVATE: only this side's own agent may read it
  packet: SharePacket; // approved by this side; may cross the bridge
}

export interface IntakeContext {
  name: string;
  partnerName: string;
  topic: string;
}

export function intakeReply(llm: LLM, ctx: IntakeContext, history: ChatTurn[]) {
  return llm.chat({ step: "intake", system: P.intakeSystem(ctx), messages: history, effort: "medium" });
}

/** Private safety screen over this person's own conversation so far. Never seen by the partner. */
export function screenIntake(llm: LLM, ctx: IntakeContext, history: ChatTurn[]) {
  return llm.structured({
    step: "screen",
    system: P.screenSystem(ctx),
    prompt: P.formatTranscript(history, ctx.name),
    schema: SafetyAssessmentSchema,
    effort: "medium",
  });
}

/**
 * One intake turn: the agent's reply and the safety screen run side by side, so screening
 * adds no wait. `history` ends with the person's newest message.
 */
export async function intakeTurn(llm: LLM, ctx: IntakeContext, history: ChatTurn[]) {
  const [reply, safety] = await Promise.all([intakeReply(llm, ctx, history), screenIntake(llm, ctx, history)]);
  return { reply, safety };
}

export function draftPacket(llm: LLM, ctx: IntakeContext, history: ChatTurn[]) {
  return llm.structured({
    step: "draft",
    system: P.draftSystem(ctx),
    prompt: P.formatTranscript(history, ctx.name),
    schema: DraftResultSchema,
  });
}

export async function runBridge(llm: LLM, sides: Record<Role, Side>): Promise<BridgeResult> {
  const both = <T>(fn: (r: Role) => Promise<T>) =>
    Promise.all([fn("a"), fn("b")]).then(([a, b]) => ({ a, b }) as Record<Role, T>);

  // 1. Each agent reflects the OTHER person's packet. Inputs: that packet only.
  const reflections = await both((speaker) => {
    const listener = otherRole(speaker);
    return llm.structured({
      step: "reflect",
      system: P.reflectSystem({ listenerName: sides[listener].name, speakerName: sides[speaker].name }),
      prompt: P.formatPacket(sides[speaker].packet),
      schema: ReflectionSchema,
    });
  });

  // 2. Each owner's agent checks the reflection of its packet. Inputs: own packet + reflection.
  const checks = await both((owner) =>
    llm.structured({
      step: "check",
      system: P.checkSystem({ ownerName: sides[owner].name, listenerName: sides[otherRole(owner)].name }),
      prompt: P.checkPrompt(sides[owner].packet, reflections[owner]),
      schema: ReflectionCheckSchema,
      effort: "medium",
    }),
  );

  // 3. Neutral mediator. Inputs: packets + reflections + checks. No intake.
  const reconciliation = await llm.structured({
    step: "mediate",
    system: P.mediatorSystem({ nameA: sides.a.name, nameB: sides.b.name }),
    prompt: P.mediatorPrompt({
      nameA: sides.a.name,
      nameB: sides.b.name,
      packetA: sides.a.packet,
      packetB: sides.b.packet,
      reflectionOfA: reflections.a,
      reflectionOfB: reflections.b,
      checkA: checks.a,
      checkB: checks.b,
    }),
    schema: ReconciliationSchema,
  });

  // 4. Private debriefs. The only step that reads intake, and only the owner's own.
  const debriefs = await both((me) => {
    const them = otherRole(me);
    return llm.structured({
      step: "debrief",
      system: P.debriefSystem({ name: sides[me].name, partnerName: sides[them].name }),
      prompt: P.debriefPrompt({
        name: sides[me].name,
        partnerName: sides[them].name,
        intake: sides[me].intake,
        ownPacket: sides[me].packet,
        partnerPacket: sides[them].packet,
        reflectionOfOwn: reflections[me],
        reconciliation,
      }),
      schema: DebriefSchema,
    });
  });

  return { reflections, checks, reconciliation, debriefs };
}
