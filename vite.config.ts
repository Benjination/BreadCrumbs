// Vite development/build configuration. Keep platform-specific behavior out of this file.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
});