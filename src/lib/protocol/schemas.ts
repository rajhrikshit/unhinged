import { z } from "zod";

/**
 * The share packet: the ONLY thing about a participant that crosses the bridge.
 * Drafted by their own agent from the private intake, then edited and approved by them.
 */
export const SharePacketSchema = z.object({
  whatHappened: z
    .string()
    .describe("First person, observations rather than judgments: what happened from my view."),
  feelings: z.array(z.string()).describe("Feelings named plainly, e.g. 'hurt', 'invisible', 'anxious'."),
  needs: z.array(z.string()).describe("The underlying needs, e.g. 'to feel like a priority', 'reassurance'."),
  request: z.string().describe("What I'm asking for. Concrete and doable, not a demand."),
  myPart: z.string().describe("What I think my own part in this was, in my own words."),
  anythingElse: z.string().describe("Anything else I want them to know. Empty string if nothing."),
});
export type SharePacket = z.infer<typeof SharePacketSchema>;

export const SafetyAssessmentSchema = z.object({
  level: z.enum(["none", "halt"]),
  kind: z.enum(["none", "at_risk", "harm_to_others", "self_harm"]),
  reason: z.string().describe("One sentence for internal use. Empty string when level is none."),
});
export type SafetyAssessment = z.infer<typeof SafetyAssessmentSchema>;

export const DraftResultSchema = z.object({
  packet: SharePacketSchema,
  safety: SafetyAssessmentSchema,
});
export type DraftResult = z.infer<typeof DraftResultSchema>;

/** One agent's reflection of the other person's packet: "what I heard is…". Crosses the bridge. */
export const ReflectionSchema = z.object({
  heard: z.string().describe("A faithful reflection of their experience, feelings, needs and request."),
  clarifyingQuestions: z.array(z.string()).describe("Zero to two genuine questions. No rhetorical ones."),
});
export type Reflection = z.infer<typeof ReflectionSchema>;

/** The packet owner's agent checks the reflection against the approved packet. */
export const ReflectionCheckSchema = z.object({
  accuracy: z.enum(["accurate", "partly", "missed"]),
  corrections: z.string().describe("What was missed or distorted. Empty string if accurate."),
});
export type ReflectionCheck = z.infer<typeof ReflectionCheckSchema>;

/** Neutral moderator output. Never a verdict. */
export const ReconciliationSchema = z.object({
  sharedGround: z.array(z.string()),
  misreadings: z.array(z.string()).describe("Places where one person likely misread the other's intent."),
  tensions: z.array(z.string()).describe("Needs that genuinely pull in different directions."),
  proposals: z.array(z.string()).describe("Small, concrete, mutual things to try."),
});
export type Reconciliation = z.infer<typeof ReconciliationSchema>;

/** Private debrief, shown only to its owner. */
export const DebriefSchema = z.object({
  theirSide: z.string().describe("Their experience, put the way this person will be able to hear it."),
  whatYouMayHaveMissed: z.string(),
  yourPart: z.string().describe("Specific, honest, kind. Never empty, never generic."),
  whatTheyOwn: z.string().describe("What the other person acknowledged as their own part."),
  oneThingToTry: z.string(),
  conversationOpener: z.string().describe("A first sentence they could actually say to start the real conversation."),
});
export type Debrief = z.infer<typeof DebriefSchema>;

export type Role = "a" | "b";
export const otherRole = (r: Role): Role => (r === "a" ? "b" : "a");

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface BridgeResult {
  reflections: Record<Role, Reflection>; // reflections[a] = B's agent's reflection of A's packet
  checks: Record<Role, ReflectionCheck>; // checks[a] = A's agent checking reflections[a]
  reconciliation: Reconciliation;
  debriefs: Record<Role, Debrief>;
}
