import { defineConfig } from "drizzle-kit";
import { dbConfig } from "./src/lib/db/config";

export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  dialect: "turso",
  dbCredentials: dbConfig(),
});
