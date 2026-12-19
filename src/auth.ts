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
// - Bäst i en ram: webbdelen Lagappen THH Team 16 hämtar inloggningen åt appen med SharePoints egen inloggning
//   (helt tyst, även i Teams på Mac och i mobilen). Appen ber då webbdelen om token i stället för att logga in
//   själv. Kräver att behörigheterna är godkända under API-åtkomst i SharePoint administrationscenter; annars
//   används sätten ovan.
// - Inloggningen sparas i localStorage, så den gäller även i nya flikar och nästa gång appen öppnas.

let pca: IPublicClientApplication | null = null;
let inTeams = false;
/** Appen visas i en ram på en annan sida (SharePoint), inte i Teams egen app-ram. */
let embedded = false;
let loginHint: string | undefined;
/** Inloggningen kommer från webbdelen runt ramen: uppgifterna om den inloggade (ur appens egen token). */
let hostClaims: Record<string, unknown> | null = null;

const HINT_KEY = "thh-login-hint";
const AUTO_KEY = "thh-auto-login";
const base = () => window.location.origin + window.location.pathname;
const authority = () => `https://login.microsoftonline.com/${config.tenantId ?? "organizations"}`;
const remember = (username?: string) => { if (username) localStorage.setItem(HINT_KEY, username); };

let started: Promise<{ inTeams: boolean }> | null = null;
/** Startar inloggningen en gång, även om den anropas flera gånger. */
export const initAuth = () => (started ??= start());

async function start(): Promise<{ inTeams: boolean }> {
  // I en SharePoint-ram svarar ingen Teams på initialize() – och SharePoint räknas som en giltig värd av
  // Teams-biblioteket, så det väntar för evigt. Fråga därför inte Teams där, och vänta aldrig länge.
  if (!inSharePointFrame()) {
    try {
      await withTimeout(teamsApp.initialize(), 5000);
      inTeams = true;
      loginHint = (await teamsApp.getContext()).user?.loginHint;
    } catch {
      inTeams = false;
    }
  }
  embedded = !inTeams && isFramed();
  let broker = false;
  if (embedded) ({ hint: loginHint, broker } = await askHost());
  if (!config.clientId) return { inTeams };
  if (broker) {
    // Webbdelen kan hämta inloggningen. Appens egen token ger approllerna och visar att man får använda appen.
    try {
      hostClaims = decodeClaims(await hostToken(appResource()));
      return { inTeams };
    } catch (e) {
      console.warn("Team 16: webbdelen kunde inte hämta inloggningen, loggar in själv:", (e as Error).message);
    }
  }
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

const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);

/** Ramen ligger direkt på en SharePoint-sida (inte i Teams egen app-ram). */
function inSharePointFrame(): boolean {
  if (!isFramed()) return false;
  const parent = location.ancestorOrigins?.[0] ?? (document.referrer ? new URL(document.referrer).origin : "");
  return /^https:\/\/[a-z0-9-]+\.sharepoint\.com$/i.test(parent);
}

function isFramed(): boolean {
  try {
    return window.self !== window.parent;
  } catch {
    return true;
  }
}

/** Sidor runt ramen som får tala med appen: SharePoint. */
const HOST_ORIGIN = /^https:\/\/[a-z0-9-]+\.sharepoint\.com$/i;
let hostOrigin = "";

/**
 * Frågar sidan runt ramen vem som är inloggad och om den kan hämta inloggningen åt appen. Webbdelen
 * Lagappen THH Team 16 svarar; svarar ingen (t.ex. den vanliga Embed-webbdelen) går det vidare efter en kort stund.
 */
function askHost(): Promise<{ hint?: string; broker: boolean }> {
  return new Promise((resolve) => {
    const done = (r: { hint?: string; broker: boolean }) => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
      resolve(r);
    };
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window.parent || !HOST_ORIGIN.test(e.origin)) return;
      const d = e.data as { type?: string; loginHint?: unknown; broker?: unknown } | null;
      if (d?.type !== "thh-team16:host") return;
      hostOrigin = e.origin;
      done({ hint: typeof d.loginHint === "string" && d.loginHint.includes("@") ? d.loginHint : undefined, broker: !!d.broker });
    };
    const timer = setTimeout(() => done({ broker: false }), 1500);
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "thh-team16:hello" }, "*");
  });
}

/** Appens eget API i Entra (Exponera ett API → api://<klient-id>) – dess token bär approllerna. */
const appResource = () => `api://${config.clientId}`;

const hostCache = new Map<string, { token: string; exp: number }>();
const hostPending = new Map<string, Promise<string>>();

/** Token för en resurs (t.ex. https://graph.microsoft.com), hämtad av webbdelen runt ramen. */
function hostToken(resource: string): Promise<string> {
  const hit = hostCache.get(resource);
  if (hit && hit.exp - 120_000 > Date.now()) return Promise.resolve(hit.token);
  const pending = hostPending.get(resource);
  if (pending) return pending;
  const p = new Promise<string>((resolve, reject) => {
    const id = crypto.randomUUID();
    const done = () => { window.removeEventListener("message", onMessage); clearTimeout(timer); hostPending.delete(resource); };
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window.parent || e.origin !== hostOrigin) return;
      const d = e.data as { type?: string; id?: string; token?: unknown; error?: unknown } | null;
      if (d?.type !== "thh-team16:token-result" || d.id !== id) return;
      done();
      if (typeof d.token === "string" && d.token) {
        const exp = Number(decodeClaims(d.token).exp ?? 0) * 1000;
        hostCache.set(resource, { token: d.token, exp });
        resolve(d.token);
      } else reject(new Error(String(d.error ?? "Ingen token från SharePoint.")));
    };
    const timer = setTimeout(() => { done(); reject(new Error("SharePoint svarade inte på inloggningen.")); }, 15000);
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "thh-team16:token", id, resource }, hostOrigin);
  });
  hostPending.set(resource, p);
  return p;
}

/** Läser uppgifterna (claims) i en token. Bara för att visa namn och roller – tokenen kontrolleras av Microsoft Graph. */
function decodeClaims(token: string): Record<string, unknown> {
  const part = token.split(".")[1] ?? "";
  const json = atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(json, (c) => c.charCodeAt(0))));
}

let pendingLogin: Promise<string> | null = null;

/** Token för andra resurser än Graph (t.ex. SharePoint) – bara tyst, aldrig en inloggningsruta. */
export async function getTokenSilent(scopes: string[]): Promise<string | null> {
  if (hostClaims) return hostToken(new URL(scopes[0]).origin).catch(() => null);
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
  if (hostClaims) {
    if (extra.length) throw new Error("Det här går inte på SharePoint-sidan. Öppna appen i ett eget fönster eller i Teams-appen.");
    return hostToken("https://graph.microsoft.com");
  }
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
export const needsLogin = () => !hostClaims && !!pca && !inTeams && pca.getAllAccounts().length === 0;

/** Den inloggade (namn och e-post) – sparas som "Genomgånget med" när ett kontrakt signeras. */
export function currentUser(): { name: string; email: string } | null {
  if (hostClaims) {
    const email = String(hostClaims.preferred_username ?? hostClaims.upn ?? hostClaims.unique_name ?? "");
    return { name: String(hostClaims.name ?? email), email };
  }
  const account = pca?.getActiveAccount() ?? pca?.getAllAccounts()[0];
  return account ? { name: account.name ?? account.username, email: account.username } : null;
}

/** Den inloggades id i Entra (oid) – används för närvaro och profilbild. */
export function currentUserId(): string | undefined {
  if (hostClaims) return hostClaims.oid as string | undefined;
  const account = pca?.getActiveAccount() ?? pca?.getAllAccounts()[0];
  return (account?.idTokenClaims?.oid as string | undefined) ?? account?.localAccountId;
}

/** Approllerna (Isledare/Ledare/Foralder) i den inloggades ID-token. */
export function tokenRoles(): unknown {
  if (hostClaims) return hostClaims.roles;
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
  if (hostClaims) return; // Inloggningen följer SharePoint-kontot.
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
