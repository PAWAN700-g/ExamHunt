import "dotenv/config";
import { defineConfig, env } from "prisma/config";

// Prefer explicit DIRECT_URL (local Postgres or Render direct URL), then Neon's unpooled URL for migrations.
const migrationDatasourceUrl =
  process.env.DIRECT_URL ||
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.DATABASE_URL ||
  env("DIRECT_URL");

export default defineConfig({
  schema: "./prisma/schema.prisma",
  datasource: {
    url: migrationDatasourceUrl,
  },
});