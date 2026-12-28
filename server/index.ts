import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

if (existsSync(".env")) process.loadEnvFile(".env");
process.env.DATABASE_URL ??= "file:./dev.db";

// Ensure SQLite database and demo data exist after ephemeral container restarts
if (process.env.DATABASE_URL.startsWith("file:")) {
  const dbFile = resolve("prisma", process.env.DATABASE_URL.replace(/^file:/, ""));
  if (!existsSync(dbFile)) {
    execSync("npx prisma db push --skip-generate", { stdio: "inherit", env: process.env });
    if (process.env.SKIP_DEMO_SEED !== "true") {
      execSync("npx tsx prisma/seed.ts", { stdio: "inherit", env: process.env });
    }
  }
}

const { createApp } = await import("./app.ts");

const port = Number(process.env.PORT ?? process.env.API_PORT ?? 3000);
const isDev = process.env.NODE_ENV !== "production";

let viteMiddleware;
if (isDev) {
  const { createServer } = await import("vite");
  const vite = await createServer({
    server: { middlewareMode: true, allowedHosts: true, hmr: false, ws: false },
    appType: "spa",
  });
  // Patch /@vite/client so it never attempts dead HMR WebSocket connections inside proxied preview iframes
  let patchedClient: string | null = null;
  viteMiddleware = async (
    req: import("express").Request,
    res: import("express").Response,
    next: import("express").NextFunction,
  ) => {
    if (req.url === "/@vite/client" || req.url.startsWith("/@vite/client?")) {
      if (patchedClient === null) {
        const result = await vite.transformRequest("/@vite/client");
        if (result?.code) {
          patchedClient = result.code
            .replace(/await wsTransport\.connect\(handlers\);/g, "return;")
            .replace(/ws\.send\(JSON\.stringify\(data\)\);/g, "ws?.readyState === 1 && ws.send(JSON.stringify(data));");
        }
      }
      if (patchedClient !== null) {
        res.setHeader("Content-Type", "application/javascript; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");
        res.end(patchedClient);
        return;
      }
    }
    vite.middlewares(req, res, next);
  };
}

createApp({ vite: viteMiddleware }).listen(port, "0.0.0.0", () => {
  console.log(`server http://0.0.0.0:${port}`);
});
