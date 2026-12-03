import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

const workspace = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, workspace, "BIOSEQAI_");
  const proxy = {
    "/api": {
      target: env.BIOSEQAI_DEV_BACKEND_URL || "http://127.0.0.1:8000",
      changeOrigin: true,
    },
  };

  return {
    envDir: workspace,
    plugins: [react(), tailwindcss()],
    server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy },
    preview: { host: "127.0.0.1", proxy },
    test: { environment: "jsdom" },
  };
});
