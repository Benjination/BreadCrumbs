// Vite development/build configuration. GitHub Pages serves this project under /BreadCrumbs/.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "/BreadCrumbs/" : "/",
  plugins: [react()],
}));