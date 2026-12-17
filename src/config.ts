// Inställningar för koppling till tenanten och SharePoint-listorna.
// Värdena läses från Vite-miljövariabler (.env.local) så att inget tenant-specifikt behöver checkas in.
// Utan VITE_CLIENT_ID körs appen med testdata (bra för design och utveckling).

export const config = {
  tenantId: import.meta.env.VITE_TENANT_ID as string | undefined,
  clientId: import.meta.env.VITE_CLIENT_ID as string | undefined,
  /** T.ex. "contoso.sharepoint.com:/sites/Lag" (Graph-format: värdnamn:/sökväg) */
  site: import.meta.env.VITE_SP_SITE as string | undefined,
};

export const useMockData = !config.clientId || import.meta.env.VITE_USE_MOCK === "1";

/**
 * Namn på SharePoint-listorna och vilka kolumner (interna namn) som motsvarar appens fält.
 * OBS: Detta är en gissning tills vi har sett exporten av Power Appen – justera mot era listor.
 */
export const lists = {
  players: {
    name: "Spelare",
    fields: {
      firstName: "Fornamn",
      lastName: "Efternamn",
      number: "Nummer",
      position: "Position",
      level: "Niva",
      shoots: "Skjuter",
      birthYear: "Fodelsear",
      photoUrl: "Bild",
      guardianEmails: "Vardnadshavare",
      active: "Aktiv",
      tagline: "Idolkortstext",
    },
  },
  matches: {
    name: "Matcher",
    fields: {
      title: "Title",
      kind: "Typ",
      opponent: "Motstandare",
      date: "Datum",
      meetTime: "Samling",
      venue: "Plats",
      notes: "Info",
    },
  },
  callups: {
    name: "Kallelser",
    fields: {
      matchId: "MatchId",
      playerId: "SpelareId",
      team: "Lag",
      status: "Status",
    },
  },
} as const;

export const graphScopes = ["User.Read", "Sites.ReadWrite.All", "Mail.Send"];
