import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";
import { dbConfig } from "./config";

const globalForDb = globalThis as unknown as { db?: ReturnType<typeof drizzle<typeof schema>> };

// Reuse the client across hot reloads in dev.
export const db = globalForDb.db ?? drizzle(createClient(dbConfig()), { schema });
if (process.env.NODE_ENV !== "production") globalForDb.db = db;
