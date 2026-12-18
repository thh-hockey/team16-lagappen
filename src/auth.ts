import {
  createNestablePublicClientApplication,
  InteractionRequiredAuthError,
  type IPublicClientApplication,
} from "@azure/msal-browser";
import { app as teamsApp } from "@microsoft/teams-js";
import { config, graphScopes } from "./config";

// Inloggning:
// - I Teams (och Outlook/M365-appen) används Nested App Authentication (NAA): Teams ger appen en
//   Graph-token för den inloggade användaren utan extra inloggningsruta och utan egen server.
// - I en vanlig webbläsare faller MSAL automatiskt tillbaka på vanlig popup-inloggning.

let pca: IPublicClientApplication | null = null;
let inTeams = false;

export async function initAuth(): Promise<{ inTeams: boolean }> {
  try {
    await teamsApp.initialize();
    inTeams = true;
  } catch {
    inTeams = false;
  }
  if (!config.clientId) return { inTeams };
  pca = await createNestablePublicClientApplication({
    auth: {
      clientId: config.clientId,
      authority: `https://login.microsoftonline.com/${config.tenantId ?? "organizations"}`,
      redirectUri: window.location.origin + window.location.pathname,
    },
  });
  return { inTeams };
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
  if (extra.length) {
    const res = await pca.acquireTokenPopup({ scopes, account });
    pca.setActiveAccount(res.account);
    return res.accessToken;
  }
  // Flera anrop samtidigt (spelare, matcher, motståndare) ska dela på EN inloggningsruta.
  pendingLogin ??= pca
    .acquireTokenPopup({ scopes: graphScopes })
    .then((res) => {
      pca!.setActiveAccount(res.account);
      return res.accessToken;
    })
    .finally(() => (pendingLogin = null));
  return pendingLogin;
}

export const isInTeams = () => inTeams;

/** Utanför Teams måste användaren klicka på "Logga in" första gången (annars blockerar webbläsaren popupen). */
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
