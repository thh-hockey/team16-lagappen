import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// base "./" gör att appen fungerar på en undersökväg (t.ex. GitHub Pages /thh-team16-app/).
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { port: 5173 },
});
