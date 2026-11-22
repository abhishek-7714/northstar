import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle for Docker/VPS hosting (node server.js).
  output: "standalone",
  // Native SQLite module must be loaded from node_modules, not bundled.
  serverExternalPackages: ["better-sqlite3"],
};

export default nextConfig;
