import {
  createNestablePublicClientApplication,
  InteractionRequiredAuthError,
  type IPublicClientApplication,
} from "@azure/msal-browser";
import { app as teamsApp } from "@microsoft/teams-js";
import { config, graphScopes } from "./config";

// Inloggning (SSO – den som redan är inloggad med sitt Entra-konto ska inte behöva logga in igen):
// - I Teams (och Outlook/M365-appen) används Nested App Authentication (NAA): Teams ger appen en
//   token för den inloggade användaren utan inloggningsruta och utan egen server.
// - I en vanlig webbläsare provas först en tyst inloggning med den Entra-session som redan finns i
//   webbläsaren (ssoSilent). Går det inte (t.ex. Safari, som blockerar tredjepartscookies) skickas den som
//   loggat in tidigare automatiskt via Microsofts inloggning och tillbaka – med en befintlig session sker
//   det utan att man behöver skriva något. Annars visas knappen "Logga in".
// - Inbäddad i en ram (t.ex. SharePoint-startsidan i Viva Connections) får appen inte skicka hela sidan till
//   Microsoft. Den frågar då sidan runt om vem som är inloggad (webbdelen Lagappen THH Team 16 svarar) och
//   provar en tyst inloggning med det kontot. Går inte det (Safari och Teams på Mac blockerar inloggnings-
//   cookies i ramar) loggar knappen "Logga in" in i ett popupfönster via en relässida (popup-relay.html),
//   eftersom ramen och popupen annars inte når varandra. Med en befintlig Microsoft-session behövs inget lösenord.
// - Inloggningen sparas i localStorage, så den gäller även i nya flikar och nästa gång appen öppnas.

let pca: IPublicClientApplication | null = null;
let inTeams = false;
/** Appen visas i en ram på en annan sida (SharePoint), inte i Teams egen app-ram. */
let embedded = false;
let loginHint: string | undefined;

const HINT_KEY = "thh-login-hint";
const AUTO_KEY = "thh-auto-login";
const base = () => window.location.origin + window.location.pathname;
const authority = () => `https://login.microsoftonline.com/${config.tenantId ?? "organizations"}`;
const remember = (username?: string) => { if (username) localStorage.setItem(HINT_KEY, username); };

let started: Promise<{ inTeams: boolean }> | null = null;
/** Startar inloggningen en gång, även om den anropas flera gånger. */
export const initAuth = () => (started ??= start());

async function start(): Promise<{ inTeams: boolean }> {
  try {
    await teamsApp.initialize();
    inTeams = true;
    loginHint = (await teamsApp.getContext()).user?.loginHint;
  } catch {
    inTeams = false;
  }
  embedded = !inTeams && isFramed();
  if (embedded) loginHint = await hostLoginHint();
  if (!config.clientId) return { inTeams };
  pca = await createNestablePublicClientApplication({
    auth: {
      clientId: config.clientId,
      authority: authority(),
      redirectUri: base(),
      // I en ram: popupen öppnas via relässidan, som skickar svaret tillbaka till ramen.
      ...(embedded ? { popupRelayUri: new URL("popup-relay.html", base()).href, popupRelayProtocolVersion: 2 as const } : {}),
    },
    cache: { cacheLocation: "localStorage" },
    // Den tysta inloggningen ska inte låta någon vänta länge om den inte går.
    system: { iframeBridgeTimeout: 6000 },
  });
  if (!inTeams && !embedded) {
    // Tillbaka från Microsofts inloggning (loginRedirect)?
    const back = await pca.handleRedirectPromise().catch((e) => { console.warn("Team 16: inloggningen avbröts:", e); return null; });
    if (back?.account) { pca.setActiveAccount(back.account); remember(back.account.username); }
  }
  if (!pca.getActiveAccount() && pca.getAllAccounts().length) pca.setActiveAccount(pca.getAllAccounts()[0]);
  if (!pca.getActiveAccount()) await trySso();
  return { inTeams };
}

/** Tyst inloggning med den session som redan finns (Teams eller webbläsarens Entra-inloggning). */
async function trySso() {
  if (!pca) return;
  try {
    const res = await pca.ssoSilent({
      scopes: graphScopes,
      loginHint: loginHint ?? localStorage.getItem(HINT_KEY) ?? undefined,
    });
    pca.setActiveAccount(res.account);
    remember(res.account?.username);
    return;
  } catch (e) {
    if (inTeams) return; // Teams frågar själv vid första tokenhämtningen.
    if (embedded) return; // I en ram: knappen "Logga in" öppnar ett popupfönster.
    console.info("Team 16: tyst inloggning gick inte:", (e as Error).message);
  }
  // Har man loggat in förut: gå via Microsofts inloggning direkt (en gång per flik, så att det aldrig loopar).
  const hint = localStorage.getItem(HINT_KEY);
  if (hint && !sessionStorage.getItem(AUTO_KEY)) {
    sessionStorage.setItem(AUTO_KEY, "1");
    await pca.loginRedirect({ scopes: graphScopes, loginHint: hint });
  }
}

/**
 * Knappen "Logga in" utanför Teams: Microsofts inloggning i samma fönster (fungerar även på iPhone).
 * I en ram: i ett popupfönster i stället, och appen laddas om inloggad.
 */
export async function signIn() {
  if (!pca) throw new Error("Inloggningen är inte konfigurerad (VITE_CLIENT_ID saknas).");
  const hint = loginHint ?? localStorage.getItem(HINT_KEY) ?? undefined;
  if (!embedded) {
    await pca.loginRedirect({ scopes: graphScopes, loginHint: hint });
    return;
  }
  const res = await pca.loginPopup({ scopes: graphScopes, loginHint: hint });
  pca.setActiveAccount(res.account);
  remember(res.account?.username);
  location.reload();
}

/** Popupen stoppades av webbläsaren (eller Teams) – då får man öppna appen i ett eget fönster. */
export const isPopupBlocked = (e: unknown) =>
  ["popup_window_error", "empty_window_error"].includes((e as { errorCode?: string })?.errorCode ?? "");

/** Användaren stängde inloggningsfönstret själv. */
export const isUserCancelled = (e: unknown) => (e as { errorCode?: string })?.errorCode === "user_cancelled";

/** Inloggning krävs igen i ramen (sparad inloggning har gått ut) – visa knappen i stället för ett felmeddelande. */
export class LoginRequiredError extends Error {
  constructor() { super("Logga in igen för att se spelare och matcher."); }
}

/** Adress för att öppna appen i ett eget fönster (samma flik som visas nu). */
export const standaloneUrl = () => base() + location.hash;

function isFramed(): boolean {
  try {
    return window.self !== window.parent;
  } catch {
    return true;
  }
}

/**
 * Frågar sidan runt ramen vem som är inloggad. Webbdelen Lagappen THH Team 16 svarar med kontots
 * e-postadress, så att den tysta inloggningen vet vilket konto den ska använda. Svarar ingen (t.ex. den
 * vanliga Embed-webbdelen) går det vidare utan efter en kort stund.
 */
function hostLoginHint(): Promise<string | undefined> {
  return new Promise((resolve) => {
    const done = (hint?: string) => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
      resolve(hint);
    };
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window.parent || !/^https:\/\/[a-z0-9-]+\.sharepoint\.com$/i.test(e.origin)) return;
      const d = e.data as { type?: string; loginHint?: unknown } | null;
      if (d?.type === "thh-team16:host" && typeof d.loginHint === "string" && d.loginHint.includes("@")) done(d.loginHint);
    };
    const timer = setTimeout(() => done(), 1500);
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "thh-team16:hello" }, "*");
  });
}

let pendingLogin: Promise<string> | null = null;

/** Token för andra resurser än Graph (t.ex. SharePoint) – bara tyst, aldrig en inloggningsruta. */
export async function getTokenSilent(scopes: string[]): Promise<string | null> {
  const account = pca?.getActiveAccount() ?? pca?.getAllAccounts()[0];
  if (!pca || !account) return null;
  try {
    return (await pca.acquireTokenSilent({ scopes, account })).accessToken;
  } catch {
    return null;
  }
}

/** `extra`: behörigheter utöver de vanliga, t.ex. Sites.Manage.All för att skapa listor (bara Admin-sidan). */
export async function getGraphToken(extra: string[] = []): Promise<string> {
  if (!pca) throw new Error("Inloggningen är inte konfigurerad (VITE_CLIENT_ID saknas).");
  const account = pca.getActiveAccount() ?? pca.getAllAccounts()[0];
  const scopes = [...graphScopes, ...extra];
  try {
    if (account) {
      const res = await pca.acquireTokenSilent({ scopes, account });
      return res.accessToken;
    }
  } catch (e) {
    if (!(e instanceof InteractionRequiredAuthError)) throw e;
  }
  // I en ram kan ett popupfönster bara öppnas när man trycker på något – låt appen visa knappen "Logga in".
  if (embedded && !extra.length) throw new LoginRequiredError();
  if (extra.length) {
    const res = await pca.acquireTokenPopup({ scopes, account });
    pca.setActiveAccount(res.account);
    remember(res.account?.username);
    return res.accessToken;
  }
  // Flera anrop samtidigt (spelare, matcher, motståndare) ska dela på EN inloggningsruta.
  pendingLogin ??= pca
    .acquireTokenPopup({ scopes: graphScopes, loginHint })
    .then((res) => {
      pca!.setActiveAccount(res.account);
      remember(res.account?.username);
      return res.accessToken;
    })
    .finally(() => (pendingLogin = null));
  return pendingLogin;
}

export const isInTeams = () => inTeams;
export const isEmbedded = () => embedded;

/** Utanför Teams: ingen inloggning hittades (varken tyst eller sparad) – visa knappen "Logga in". */
export const needsLogin = () => !!pca && !inTeams && pca.getAllAccounts().length === 0;

/** Den inloggade (namn och e-post) – sparas som "Genomgånget med" när ett kontrakt signeras. */
export function currentUser(): { name: string; email: string } | null {
  const account = pca?.getActiveAccount() ?? pca?.getAllAccounts()[0];
  return account ? { name: account.name ?? account.username, email: account.username } : null;
}

/** Den inloggades id i Entra (oid) – används för närvaro och profilbild. */
export function currentUserId(): string | undefined {
  const account = pca?.getActiveAccount() ?? pca?.getAllAccounts()[0];
  return (account?.idTokenClaims?.oid as string | undefined) ?? account?.localAccountId;
}

/** Approllerna (Isledare/Ledare/Foralder) i den inloggades ID-token. */
export function tokenRoles(): unknown {
  const account = pca?.getActiveAccount() ?? pca?.getAllAccounts()[0];
  return account?.idTokenClaims?.roles;
}

/**
 * Loggar ut på riktigt (även från Microsoft i den här webbläsaren) – annars loggar SSO in en igen direkt.
 * Till för delade datorer och telefoner. I Teams följer inloggningen Teams-kontot.
 */
export async function signOut() {
  localStorage.removeItem(HINT_KEY);
  sessionStorage.removeItem(AUTO_KEY);
  if (!pca) return;
  const account = pca.getActiveAccount() ?? pca.getAllAccounts()[0];
  if (embedded) {
    // I en ram går det inte att skicka sidan till Microsoft – glöm inloggningen här och ladda om.
    await pca.clearCache({ account });
    location.reload();
    return;
  }
  await pca.logoutRedirect({ account, postLogoutRedirectUri: base() });
}
