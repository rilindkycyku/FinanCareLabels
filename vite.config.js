import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { NDRYSHIMET, krahasoVersionet } from "./src/lib/ndryshimet.js";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

// Web-i (Vercel) ndërtohet me package.json të repo-s, ku versioni s'rritet (e rrit vetëm workflow-i i release-it për
// Windows-in): merret versioni më i ri nga "Çka ka të re", që web-i të tregojë versionin e saktë dhe ta hapë vetë
// "Çka ka të re" pas çdo deploy-i me version të ri.
const versioni = [pkg.version, ...NDRYSHIMET.map((n) => n.versioni)].reduce((a, b) => (krahasoVersionet(b, a) > 0 ? b : a));

// Electron e shërben dist/ me protokollin app:// (shih electron/main.cjs), prandaj adresat absolute
// si "/fonts/..." dhe "/img/qmimore/..." (të motorit të çmimores) punojnë njësoj si në web.
export default defineConfig({
  plugins: [react()],
  // Versioni i programit për "Çka ka të re" dhe Cilësimet (build.ps1 e rrit te package.json para build-it).
  define: { __VERSIONI__: JSON.stringify(versioni) },
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 4000 },
});
