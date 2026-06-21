// Dev convenience: run the catalogue server and the Vite dev server together.
// The server scans ./data (override with CATALOGUE_DIR); Vite proxies /api and /catalogue to it.
import { spawn } from "node:child_process";

const env = { ...process.env, CATALOGUE_DIR: process.env.CATALOGUE_DIR || "./data" };

const procs = [
  spawn("node", ["server/index.js"], { stdio: "inherit", env }),
  spawn("npx", ["vite"], { stdio: "inherit", env }),
];

const shutdown = () => procs.forEach((p) => p.kill());
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
procs.forEach((p) =>
  p.on("exit", (code) => {
    shutdown();
    process.exit(code ?? 0);
  })
);
