import { and, eq, inArray, isNull, lt, or } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "./db";
import { bridges, participants, type BridgeRow, type ParticipantRow } from "./db/schema";
import { AnthropicLLM, type LLM } from "./protocol/llm";
import { FakeLLM } from "./protocol/fake-llm";
import { draftPacket, intakeTurn, runBridge } from "./protocol/bridge";
import { SharePacketSchema, type ChatTurn, type SharePacket } from "./protocol/schemas";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let llmSingleton: LLM | undefined;
export function getLLM(): LLM {
  llmSingleton ??= process.env.UNHINGED_FAKE_LLM === "1" ? new FakeLLM() : new AnthropicLLM();
  return llmSingleton;
}

const MAX_MESSAGE_CHARS = 4000;
const MAX_INTAKE_TURNS = 60;
/** A run older than this is assumed dead (e.g. server restarted mid-run) and may be retried. */
const STALE_RUN_MS = 10 * 60 * 1000;

export const claimCookieName = (participantId: string) => `uh_${participantId}`;

export async function createBridge(input: { topic: string; myName: string; partnerName: string }) {
  const topic = input.topic.trim().slice(0, 200);
  const myName = input.myName.trim().slice(0, 60);
  const partnerName = input.partnerName.trim().slice(0, 60);
  if (!topic || !myName || !partnerName) throw new HttpError(400, "Topic and both names are required.");

  const bridgeId = nanoid();
  const a = { id: nanoid(), token: nanoid(24), claimSecret: nanoid(32) };
  const b = { id: nanoid(), token: nanoid(24) };
  await db.transaction(async (tx) => {
    await tx.insert(bridges).values({ id: bridgeId, topic, createdAt: new Date() });
    await tx.insert(participants).values([
      { ...a, bridgeId, role: "a", name: myName },
      { ...b, bridgeId, role: "b", name: partnerName },
    ]);
  });
  return { token: a.token, participantId: a.id, claimSecret: a.claimSecret };
}

export interface Loaded {
  bridge: BridgeRow;
  me: ParticipantRow;
  partner: ParticipantRow;
}

/**
 * Load a participant by link token and enforce the one-browser claim.
 * Returns `newClaim` when this request claimed the link, so the caller can set the cookie.
 */
export async function loadByToken(
  token: string,
  cookieSecret: (participantId: string) => string | undefined,
): Promise<Loaded & { newClaim?: string }> {
  const me = await db.query.participants.findFirst({ where: eq(participants.token, token) });
  if (!me) throw new HttpError(404, "This link isn't valid, or the bridge was closed and deleted.");

  let newClaim: string | undefined;
  if (!me.claimSecret) {
    const secret = nanoid(32);
    const claimed = await db
      .update(participants)
      .set({ claimSecret: secret })
      .where(and(eq(participants.id, me.id), isNull(participants.claimSecret)))
      .returning();
    if (claimed.length === 1) {
      newClaim = secret;
      me.claimSecret = secret;
    } else {
      // Lost a race with another browser opening the same link.
      const fresh = await db.query.participants.findFirst({ where: eq(participants.id, me.id) });
      if (!fresh?.claimSecret || cookieSecret(me.id) !== fresh.claimSecret) throw claimedElsewhere();
      me.claimSecret = fresh.claimSecret;
    }
  } else if (cookieSecret(me.id) !== me.claimSecret) {
    throw claimedElsewhere();
  }

  const bridge = await db.query.bridges.findFirst({ where: eq(bridges.id, me.bridgeId) });
  const partner = await db.query.participants.findFirst({
    where: and(eq(participants.bridgeId, me.bridgeId), eq(participants.role, me.role === "a" ? "b" : "a")),
  });
  if (!bridge || !partner) throw new HttpError(500, "Bridge is incomplete.");
  return { bridge, me, partner, newClaim };
}

const claimedElsewhere = () =>
  new HttpError(403, "This link has already been opened in another browser. Open it there to continue.");

function assertEditable({ bridge, me }: Loaded) {
  if (bridge.status === "closed") throw new HttpError(409, "This bridge was closed.");
  if (bridge.status !== "intake") throw new HttpError(409, "The bridge has already started.");
  if (me.packetStatus === "approved") throw new HttpError(409, "You've already approved what to share.");
  if (me.safety?.level === "halt") throw new HttpError(409, "This bridge is paused.");
}

const ctxOf = ({ bridge, me, partner }: Loaded) => ({ name: me.name, partnerName: partner.name, topic: bridge.topic });

export async function sendIntakeMessage(loaded: Loaded, text: string): Promise<ChatTurn[]> {
  assertEditable(loaded);
  const content = text.trim().slice(0, MAX_MESSAGE_CHARS);
  if (!content) throw new HttpError(400, "Message is empty.");
  if (loaded.me.intake.length >= MAX_INTAKE_TURNS) throw new HttpError(409, "This conversation is full. Draft what to share.");

  const history: ChatTurn[] = [...loaded.me.intake, { role: "user", content }];
  const { reply, safety } = await intakeTurn(getLLM(), ctxOf(loaded), history);
  const next: ChatTurn[] = [...history, { role: "assistant", content: reply }];
  // A new message invalidates any earlier draft. The screen only ever escalates: a halt pauses
  // the bridge (the person sees support options, the partner sees "in progress"), and a later
  // calm-looking turn never clears it.
  await db
    .update(participants)
    .set({ intake: next, packetStatus: "none", ...(safety.level === "halt" ? { safety } : {}) })
    .where(eq(participants.id, loaded.me.id));
  return next;
}

export async function draft(loaded: Loaded) {
  assertEditable(loaded);
  if (!loaded.me.intake.some((t) => t.role === "user")) throw new HttpError(400, "Tell your agent what happened first.");
  const { packet, safety } = await draftPacket(getLLM(), ctxOf(loaded), loaded.me.intake);
  await db
    .update(participants)
    .set({ packet, packetStatus: "draft", safety })
    .where(eq(participants.id, loaded.me.id));
  return { packet, safety };
}

/** Approve the (possibly edited) packet. Returns true if this approval should start the bridge. */
export async function approve(loaded: Loaded, edited: unknown): Promise<boolean> {
  assertEditable(loaded);
  if (loaded.me.packetStatus !== "draft") throw new HttpError(409, "Draft what to share first.");
  const parsed = SharePacketSchema.safeParse(edited);
  if (!parsed.success) throw new HttpError(400, "That share packet isn't complete.");
  const packet = sanitizePacket(parsed.data);
  if (!packet.myPart) throw new HttpError(400, "Please keep something in \"my part\". It's what makes this work.");

  await db
    .update(participants)
    .set({ packet, packetStatus: "approved" })
    .where(eq(participants.id, loaded.me.id));
  return tryStartRun(loaded.bridge.id);
}

function sanitizePacket(p: SharePacket): SharePacket {
  const s = (v: string) => v.trim().slice(0, 1500);
  const list = (v: string[]) => v.map(s).filter(Boolean).slice(0, 8);
  return {
    whatHappened: s(p.whatHappened),
    feelings: list(p.feelings),
    needs: list(p.needs),
    request: s(p.request),
    myPart: s(p.myPart),
    anythingElse: s(p.anythingElse),
  };
}

/** Atomically move intake|failed|stale-running -> running, if both packets are approved and safe. */
export async function tryStartRun(bridgeId: string, { allowRetry = false } = {}): Promise<boolean> {
  const ps = await db.query.participants.findMany({ where: eq(participants.bridgeId, bridgeId) });
  const ready = ps.length === 2 && ps.every((p) => p.packetStatus === "approved" && p.safety?.level !== "halt");
  if (!ready) return false;

  const startable = allowRetry
    ? or(
        eq(bridges.status, "intake"),
        eq(bridges.status, "failed"),
        and(eq(bridges.status, "running"), lt(bridges.runStartedAt, new Date(Date.now() - STALE_RUN_MS))),
      )
    : eq(bridges.status, "intake");
  const updated = await db
    .update(bridges)
    .set({ status: "running", runStartedAt: new Date(), error: null })
    .where(and(eq(bridges.id, bridgeId), startable))
    .returning();
  return updated.length === 1;
}

export async function executeRun(bridgeId: string): Promise<void> {
  try {
    const ps = await db.query.participants.findMany({ where: eq(participants.bridgeId, bridgeId) });
    const side = (role: "a" | "b") => {
      const p = ps.find((x) => x.role === role)!;
      return { name: p.name, intake: p.intake, packet: p.packet! };
    };
    const result = await runBridge(getLLM(), { a: side("a"), b: side("b") });
    await db.update(bridges).set({ status: "complete", result }).where(eq(bridges.id, bridgeId));
  } catch (err) {
    console.error(`[bridge ${bridgeId}] run failed`, err);
    await db
      .update(bridges)
      .set({ status: "failed", error: err instanceof Error ? err.message : String(err) })
      .where(eq(bridges.id, bridgeId));
  }
}

/** Closing deletes the whole bridge, for both people. Every closure looks the same to the other side. */
export async function closeBridge(loaded: Loaded) {
  if (loaded.bridge.status === "running") throw new HttpError(409, "The bridge is running. Try again in a minute.");
  await deleteBridges([loaded.bridge.id]);
}

/** Everything is deleted this long after a bridge starts. The landing page promises this. */
export const RETENTION_DAYS = 30;

export async function purgeExpired(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const expired = await db.select({ id: bridges.id }).from(bridges).where(lt(bridges.createdAt, cutoff));
  await deleteBridges(expired.map((b) => b.id));
  return expired.length;
}

async function deleteBridges(ids: string[]) {
  if (!ids.length) return;
  await db.transaction(async (tx) => {
    await tx.delete(participants).where(inArray(participants.bridgeId, ids));
    await tx.delete(bridges).where(inArray(bridges.id, ids));
  });
}
