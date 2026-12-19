import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// base "./" gör att appen fungerar på en undersökväg (t.ex. GitHub Pages /thh-team16-app/).
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { port: 5173 },
  // popup-relay.html: relässidan för inloggning när appen är inbäddad i SharePoint (se src/popupRelay.ts).
  build: { rollupOptions: { input: { main: "index.html", relay: "popup-relay.html" } } },
});
