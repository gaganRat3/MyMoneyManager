import { defineConfig } from "vite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

function precacheServiceWorkerPlugin() {
  return {
    name: "precache-service-worker",
    closeBundle() {
      const distDir = path.resolve(process.cwd(), "dist");
      const swPath = path.join(distDir, "sw.js");
      if (!fs.existsSync(swPath)) return;

      const assetsDir = path.join(distDir, "assets");
      const assetUrls = fs.existsSync(assetsDir)
        ? fs
            .readdirSync(assetsDir)
            .filter((file) => !file.endsWith(".map"))
            .map((file) => `/assets/${file}`)
        : [];

      const precacheUrls = ["/", "/manifest.webmanifest", "/icon.svg", ...assetUrls];
      const hash = crypto
        .createHash("sha256")
        .update(precacheUrls.join("|"))
        .digest("hex")
        .slice(0, 10);

      let swSource = fs.readFileSync(swPath, "utf8");
      swSource = swSource.replace(
        '"__CACHE_NAME__"',
        JSON.stringify(`my-money-manager-${hash}`),
      );
      swSource = swSource.replace(
        '["/", "/manifest.webmanifest", "/icon.svg"]',
        JSON.stringify(precacheUrls),
      );
      fs.writeFileSync(swPath, swSource, "utf8");
    },
  };
}

export default defineConfig({
  plugins: [precacheServiceWorkerPlugin()],
});

