import dotenv from "dotenv";
import { defineConfig, env } from "prisma/config";

// Neon: migrations must hit the direct (unpooled) endpoint — pooled
// connections break on session-level statements during migrate.
dotenv.config({ path: ".env.local" });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL_UNPOOLED"),
  },
});
