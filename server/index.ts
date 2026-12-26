import { existsSync } from "node:fs";
import { createApp } from "./app.ts";

if (existsSync(".env")) process.loadEnvFile(".env");

const port = Number(process.env.API_PORT ?? 3002);

createApp().listen(port, "127.0.0.1", () => console.log(`api http://127.0.0.1:${port}`));
