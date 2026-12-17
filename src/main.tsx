import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/archivo-black/latin-400.css";
import "@fontsource/eb-garamond/latin-500.css";
import "@fontsource/eb-garamond/latin-500-italic.css";
import "./styles.css";
import App from "./App";

// När inloggningspopupen kommer tillbaka från Microsoft laddas den här sidan i popupen med svaret
// i adressen. Då ska svaret bara lämnas över till huvudfönstret – appen ska inte starta i popupen.
const url = location.hash + location.search;
const isAuthResponse = /[#?&](code|error)=/.test(url) && /[#?&]state=/.test(url);

if (isAuthResponse) {
  import("@azure/msal-browser/redirect-bridge").then(({ broadcastResponseToMainFrame }) =>
    broadcastResponseToMainFrame().catch((e) => {
      document.body.textContent = "Inloggningen misslyckades: " + (e as Error).message;
    }),
  );
} else {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
