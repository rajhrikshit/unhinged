/**
 * Local dev uses a SQLite file. Deploys use Turso, whose Vercel integration sets
 * TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.
 */
export function dbConfig(): { url: string; authToken?: string } {
  return {
    url: process.env.TURSO_DATABASE_URL ?? process.env.DATABASE_URL ?? "file:local.db",
    authToken: process.env.TURSO_AUTH_TOKEN || undefined,
  };
}
