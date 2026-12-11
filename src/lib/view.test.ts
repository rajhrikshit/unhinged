import { describe, expect, it } from "vitest";
import type { BridgeRow, ParticipantRow } from "./db/schema";
import type { BridgeResult } from "./protocol/schemas";
import { buildView } from "./view";

const bridge = (over: Partial<BridgeRow> = {}): BridgeRow => ({
  id: "br1",
  topic: "plans changing last minute",
  status: "intake",
  result: null,
  error: null,
  runStartedAt: null,
  createdAt: new Date(0),
  ...over,
});

const person = (role: "a" | "b", over: Partial<ParticipantRow> = {}): ParticipantRow => ({
  id: `p-${role}`,
  bridgeId: "br1",
  role,
  name: role === "a" ? "Asha" : "Ben",
  token: `tok-${role}`,
  claimSecret: null,
  intake: [],
  packet: null,
  packetStatus: "none",
  safety: null,
  ...over,
});

const PRIVATE = "PRIVATE-partner-detail";

describe("buildView", () => {
  it("never includes the partner's intake, draft, safety or claim secret", () => {
    const partner = person("b", {
      intake: [{ role: "user", content: PRIVATE }],
      packet: { whatHappened: PRIVATE, feelings: [], needs: [], request: "", myPart: "x", anythingElse: "" },
      packetStatus: "draft",
      safety: { level: "halt", kind: "at_risk", reason: PRIVATE },
      claimSecret: "SECRET-CLAIM",
    });
    const json = JSON.stringify(buildView(bridge(), person("a"), partner));
    expect(json).not.toContain(PRIVATE);
    expect(json).not.toContain("SECRET-CLAIM");
    expect(json).not.toContain("at_risk");
  });

  it("makes a safety-halted partner look like one still in progress", () => {
    const halted = person("b", {
      packetStatus: "approved",
      safety: { level: "halt", kind: "at_risk", reason: "x" },
    });
    expect(buildView(bridge(), person("a"), halted).partner.stage).toBe("in_progress");
  });

  it("shows the invite token only to the creator, and only before the partner opens it", () => {
    expect(buildView(bridge(), person("a"), person("b")).inviteToken).toBe("tok-b");
    expect(buildView(bridge(), person("b"), person("a")).inviteToken).toBeNull();
    expect(buildView(bridge(), person("a"), person("b", { claimSecret: "s" })).inviteToken).toBeNull();
  });

  it("shows only my own debrief when complete", () => {
    const debrief = (who: string) => ({
      theirSide: `${who}-theirSide`,
      whatYouMayHaveMissed: "",
      yourPart: `${who}-yourPart`,
      whatTheyOwn: "",
      oneThingToTry: "",
      conversationOpener: "",
    });
    const result: BridgeResult = {
      reflections: { a: { heard: "h", clarifyingQuestions: [] }, b: { heard: "h", clarifyingQuestions: [] } },
      checks: { a: { accuracy: "accurate", corrections: "" }, b: { accuracy: "accurate", corrections: "" } },
      reconciliation: { sharedGround: [], misreadings: [], tensions: [], proposals: [] },
      debriefs: { a: debrief("ASHA"), b: debrief("BEN") },
    };
    const approved = { whatHappened: "w", feelings: [], needs: [], request: "r", myPart: "m", anythingElse: "" };
    const view = buildView(
      bridge({ status: "complete", result }),
      person("a", { packet: approved, packetStatus: "approved" }),
      person("b", { packet: approved, packetStatus: "approved" }),
    );
    const json = JSON.stringify(view);
    expect(view.outcome?.debrief.yourPart).toBe("ASHA-yourPart");
    expect(json).not.toContain("BEN-yourPart");
  });
});
