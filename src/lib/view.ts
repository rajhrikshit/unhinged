/**
 * What one participant is allowed to see. This is the ONLY function that shapes data for the
 * client, so the privacy rules live here and are unit-tested.
 *
 * Never exposed to the other side: intake, draft packets, safety assessments, debriefs, claim secrets.
 */
import type { BridgeRow, BridgeStatus, PacketStatus, ParticipantRow } from "./db/schema";
import type {
  ChatTurn,
  Debrief,
  Reconciliation,
  Reflection,
  SafetyAssessment,
  SharePacket,
} from "./protocol/schemas";

export type PartnerStage = "not_started" | "in_progress" | "ready";

export interface ParticipantView {
  topic: string;
  bridgeStatus: BridgeStatus;
  me: {
    name: string;
    role: "a" | "b";
    intake: ChatTurn[];
    packet: SharePacket | null;
    packetStatus: PacketStatus;
    safety: SafetyAssessment | null;
  };
  partner: { name: string; stage: PartnerStage };
  /** Only for the creator, and only until the partner has started: their invite token. */
  inviteToken: string | null;
  outcome: {
    debrief: Debrief;
    partnerPacket: SharePacket;
    howTheyHeardMe: Reflection;
    reconciliation: Reconciliation;
  } | null;
}

export function partnerStage(p: ParticipantRow): PartnerStage {
  const halted = p.safety?.level === "halt";
  // A safety-halted partner looks exactly like one who is still working on it.
  if (p.packetStatus === "approved" && !halted) return "ready";
  if (p.intake.length > 0 || p.packetStatus !== "none" || halted) return "in_progress";
  return "not_started";
}

export function buildView(bridge: BridgeRow, me: ParticipantRow, partner: ParticipantRow): ParticipantView {
  const stage = partnerStage(partner);
  const result = bridge.status === "complete" ? bridge.result : null;
  return {
    topic: bridge.topic,
    bridgeStatus: bridge.status,
    me: {
      name: me.name,
      role: me.role,
      intake: me.intake,
      packet: me.packet ?? null,
      packetStatus: me.packetStatus,
      safety: me.safety ?? null,
    },
    partner: { name: partner.name, stage },
    inviteToken: me.role === "a" && stage === "not_started" && !partner.claimSecret ? partner.token : null,
    outcome:
      result && partner.packet
        ? {
            debrief: result.debriefs[me.role],
            partnerPacket: partner.packet,
            howTheyHeardMe: result.reflections[me.role],
            reconciliation: result.reconciliation,
          }
        : null,
  };
}
