import type { Config } from "drizzle-kit";

/**
 * Schema source of truth: src/server/db/schema.ts. Migrations: ./drizzle
 * Load env first: set -a; . ./.env; set +a
 */
export default {
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dialect: "mysql",
  dbCredentials: {
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "closetcellar",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "closetcellar",
  },
} satisfies Config;
