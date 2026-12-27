import { defineConfig, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const apiTarget = process.env.RUNO_API ?? process.env.OPENSUNO_API ?? "http://127.0.0.1:8787";

const proxy: ProxyOptions = {
  target: apiTarget,
  changeOrigin: true,
  xfwd: true,
  configure: (server) => {
    server.on("proxyRes", (proxyRes, _req, res) => {
      proxyRes.on("close", () => {
        if (!res.writableEnded) res.end();
      });
    });
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": proxy,
      "/media": proxy,
      "/mcp": proxy,
      "/oauth": proxy,
      "/.well-known": proxy,
    },
  },
});
