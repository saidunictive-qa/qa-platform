import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "127.0.0.1",
    port: 8081,
    proxy: { "/api": `http://127.0.0.1:${process.env.API_PORT ?? 3002}` },
    // a locked archive or upload must not crash the watcher
    watch: { ignored: ["**/*.zip", "**/uploads/**"] },
  },
});
