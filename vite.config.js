import { defineConfig } from "vite";

// In dev, the frontend runs on Vite (5180) and proxies the manifest + files
// to the catalogue server (8420), which scans the volume. In production the
// server serves the built dist/ directly.
const SERVER = process.env.CATALOGUE_SERVER || "http://localhost:8420";

export default defineConfig({
  server: {
    port: 5180,
    proxy: {
      "/api": SERVER,
      "/catalogue": SERVER,
    },
  },
});
