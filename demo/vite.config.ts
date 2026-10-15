import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Relative base: the build is published as a multi-file Claude Artifact (scripts/make-artifact.mjs).
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  build: { outDir: "dist", assetsDir: "assets", cssCodeSplit: false, sourcemap: false, target: "es2022" },
});
