import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import type { BridgeResult, ChatTurn, Role, SafetyAssessment, SharePacket } from "../protocol/schemas";

export type BridgeStatus = "intake" | "running" | "complete" | "failed" | "closed";
export type PacketStatus = "none" | "draft" | "approved";

export const bridges = sqliteTable("bridges", {
  id: text("id").primaryKey(),
  topic: text("topic").notNull(),
  status: text("status").$type<BridgeStatus>().notNull().default("intake"),
  result: text("result", { mode: "json" }).$type<BridgeResult>(),
  error: text("error"),
  runStartedAt: integer("run_started_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const participants = sqliteTable("participants", {
  id: text("id").primaryKey(),
  bridgeId: text("bridge_id")
    .notNull()
    .references(() => bridges.id),
  role: text("role").$type<Role>().notNull(),
  name: text("name").notNull(),
  /** Capability secret: whoever holds the link acts as this participant (Phase 0 has no accounts). */
  token: text("token").notNull().unique(),
  /** Set on first open and mirrored in an httpOnly cookie, so a link works on one browser only. */
  claimSecret: text("claim_secret"),
  intake: text("intake", { mode: "json" }).$type<ChatTurn[]>().notNull().default([]),
  packet: text("packet", { mode: "json" }).$type<SharePacket>(),
  packetStatus: text("packet_status").$type<PacketStatus>().notNull().default("none"),
  /** PRIVATE to this participant, never shown to the other side. */
  safety: text("safety", { mode: "json" }).$type<SafetyAssessment>(),
});

export type BridgeRow = typeof bridges.$inferSelect;
export type ParticipantRow = typeof participants.$inferSelect;
