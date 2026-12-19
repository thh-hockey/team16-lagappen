import { runPopupRelay } from "@azure/msal-browser/popup-relay";

// Relässidan för inloggning när appen är inbäddad i en ram (SharePoint-startsidan). Ramen öppnar den här
// sidan som popup; sidan öppnar Microsofts inloggning och skickar svaret tillbaka till ramen. Behövs för att
// webbläsare håller en inbäddad sidas lagring åtskild från samma sida i ett eget fönster.
// Inloggningsfönstret kan bara öppnas när man trycker på något, därför knappen.

const login = "https://login.microsoftonline.com";

document.title = "Logga in – THH Team 16";
document.body.style.cssText =
  "margin:0;min-height:100vh;display:grid;place-items:center;background:#0d1117;color:#f2f2f2;font:16px system-ui,sans-serif;text-align:center";
const box = document.createElement("div");
const text = document.createElement("p");
text.textContent = "Logga in med ditt konto i föreningen.";
const button = document.createElement("button");
button.textContent = "Fortsätt till inloggningen";
button.style.cssText = "padding:12px 20px;border:0;border-radius:6px;background:#c8102e;color:#fff;font:600 15px system-ui,sans-serif;cursor:pointer";
box.append(text, button);
document.body.append(box);

button.addEventListener("click", () => {
  button.disabled = true;
  text.textContent = "Logga in i fönstret som öppnades. Det här fönstret stängs sedan av sig självt.";
  try {
    runPopupRelay({ protocolVersion: 2, allowedAuthorityOrigins: [login] });
  } catch (e) {
    text.textContent = "Inloggningen kunde inte startas: " + (e as Error).message;
  }
});
