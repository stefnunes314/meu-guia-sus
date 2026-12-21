import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

// Lê config/.env (só as variáveis VITE_* chegam ao navegador).
const envDir = fileURLToPath(new URL("../config", import.meta.url));

export default defineConfig(({ mode }) => {
  // O proxy aponta para a mesma porta que o back-end usa (PORT em config/.env).
  const env = loadEnv(mode, envDir, "");
  const api = `http://localhost:${process.env.API_PORT ?? env.PORT ?? 3001}`;
  return {
    plugins: [react(), tailwindcss()],
    envDir,
    server: { port: 5173, proxy: { "/api": api } },
    test: { environment: "jsdom", include: ["tests/**/*.test.{ts,tsx}"], setupFiles: ["./tests/setup.ts"] },
  };
});
