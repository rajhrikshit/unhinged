import type { z } from "zod";
import type { LLM, Step } from "./llm";
import type { Debrief, DraftResult, Reconciliation, Reflection, ReflectionCheck, SafetyAssessment } from "./schemas";

/**
 * Deterministic stand-in for the real model. Used in unit tests, and in local dev when
 * UNHINGED_FAKE_LLM=1, so the whole flow can be clicked through without API calls.
 */
const FIXTURES: Record<Exclude<Step, "intake">, unknown> = {
  screen: { level: "none", kind: "none", reason: "" } satisfies SafetyAssessment,
  draft: {
    packet: {
      whatHappened: "When plans changed last minute again, I found out from a text an hour before.",
      feelings: ["hurt", "unimportant"],
      needs: ["to feel like a priority", "predictability"],
      request: "Could we agree to tell each other about plan changes as soon as we know?",
      myPart: "I went quiet instead of saying how much it bothered me.",
      anythingElse: "",
    },
    safety: { level: "none", kind: "none", reason: "" },
  } satisfies DraftResult,
  reflect: {
    heard: "What I'm hearing is that the late change left you feeling like you came second.",
    clarifyingQuestions: [],
  } satisfies Reflection,
  check: { accuracy: "accurate", corrections: "" } satisfies ReflectionCheck,
  mediate: {
    sharedGround: ["You both want to feel considered by the other."],
    misreadings: ["Silence read as indifference, when it was hurt."],
    tensions: ["Spontaneity versus predictability."],
    proposals: ["Each give a heads-up as soon as plans might change."],
  } satisfies Reconciliation,
  debrief: {
    theirSide: "They felt blindsided too, and your silence felt like punishment to them.",
    whatYouMayHaveMissed: "They didn't know the plan mattered this much to you.",
    yourPart: "Going quiet left them guessing instead of letting them repair it.",
    whatTheyOwn: "They acknowledged they should have told you sooner.",
    oneThingToTry: "Say it within the day, even if it's just one sentence.",
    conversationOpener: "Hey, can we talk about last week? I think I went quiet when I should have spoken up.",
  } satisfies Debrief,
};

export interface RecordedCall {
  step: Step;
  system: string;
  input: string;
}

export class FakeLLM implements LLM {
  calls: RecordedCall[] = [];
  constructor(private overrides: Partial<Record<Step, unknown>> = {}) {}

  async chat({ step, system, messages }: Parameters<LLM["chat"]>[0]): Promise<string> {
    this.calls.push({ step, system, input: messages.map((m) => m.content).join("\n") });
    return (this.overrides.intake as string) ?? "That sounds hard. What happened right before that?";
  }

  async structured<S extends z.ZodType>({
    step,
    system,
    prompt,
    schema,
  }: Parameters<LLM["structured"]>[0] & { schema: S }): Promise<z.infer<S>> {
    this.calls.push({ step, system, input: prompt });
    const fixture = this.overrides[step] ?? FIXTURES[step as Exclude<Step, "intake">];
    return schema.parse(fixture);
  }
}
