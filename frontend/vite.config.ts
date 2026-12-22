import path from "path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  // Load env from repo root so FRONTEND_PORT / BACKEND_PORT act as single source of truth
  const rootEnv = loadEnv(mode, path.resolve(__dirname, ".."), "");
  const frontendPort = Number(rootEnv.FRONTEND_PORT || process.env.FRONTEND_PORT || 5175);
  const backendPort = Number(rootEnv.BACKEND_PORT || rootEnv.API_PORT || process.env.BACKEND_PORT || 5055);
  const apiTarget = `http://localhost:${backendPort}`;

  return {
    plugins: [react()],
    server: {
      port: frontendPort,
      strictPort: true, // Fail loudly with clear message if occupied instead of silently drifting
      proxy: {
        "/api": {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
    preview: {
      port: frontendPort,
      strictPort: true,
    },
  };
});
