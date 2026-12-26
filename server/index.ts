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
      execSync("npx tsx prisma/dummy.ts", { stdio: "inherit", env: process.env });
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
  viteMiddleware = vite.middlewares;
}

createApp({ vite: viteMiddleware }).listen(port, "0.0.0.0", () => {
  console.log(`server http://0.0.0.0:${port}`);
});
