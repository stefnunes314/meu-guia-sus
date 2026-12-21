import { defineConfig } from "vitest/config";

const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5433/meu_guia_test";

export default defineConfig({
  test: {
    env: {
      DATABASE_URL: TEST_DB,
      DIRECT_URL: TEST_DB,
      DEMO_MODE: "true",
    },
    globalSetup: ["./tests/globalSetup.ts"],
    include: ["tests/**/*.test.ts"],
    // Os testes de integração compartilham o mesmo banco PostgreSQL de teste.
    fileParallelism: false,
  },
});
