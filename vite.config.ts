// Vite development/build configuration. GitHub Pages serves this project under /BreadCrumbs/.
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "/BreadCrumbs/" : "/",
  plugins: [
    react(),
    {
      name: "include-social-share-image",
      apply: "build",
      generateBundle() {
        const image = readFileSync(new URL("./images/BreadCrumbs Weekly Journal Summary.webp", import.meta.url));
        this.emitFile({
          type: "asset",
          fileName: "images/breadcrumbs-weekly-journal-summary.webp",
          source: image,
        });
        // Keep the original-name URL available for social crawlers with cached metadata.
        this.emitFile({
          type: "asset",
          fileName: "images/BreadCrumbs Weekly Journal Summary.webp",
          source: image,
        });
      },
    },
  ],
}));