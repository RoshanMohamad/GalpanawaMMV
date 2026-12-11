import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // `prisma generate` (run on install) does not need a database, so a missing URL must not break it.
    // Migrate and seed will fail to connect with a clear error until DATABASE_URL is set in .env.
    url: process.env.DATABASE_URL ?? "postgresql://set-DATABASE_URL-in-.env@localhost:5432/missing",
  },
});
