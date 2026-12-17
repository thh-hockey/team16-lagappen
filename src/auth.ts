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

export async function getGraphToken(): Promise<string> {
  if (!pca) throw new Error("Inloggningen är inte konfigurerad (VITE_CLIENT_ID saknas).");
  const account = pca.getActiveAccount() ?? pca.getAllAccounts()[0];
  try {
    if (account) {
      const res = await pca.acquireTokenSilent({ scopes: graphScopes, account });
      return res.accessToken;
    }
  } catch (e) {
    if (!(e instanceof InteractionRequiredAuthError)) throw e;
  }
  const res = await pca.acquireTokenPopup({ scopes: graphScopes });
  pca.setActiveAccount(res.account);
  return res.accessToken;
}

export const isInTeams = () => inTeams;
