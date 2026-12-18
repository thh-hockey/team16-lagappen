// Inställningar för koppling till tenanten och SharePoint-listorna.
// Värdena läses från Vite-miljövariabler (.env.local) så att inget tenant-specifikt behöver checkas in.
// Utan VITE_CLIENT_ID körs appen med testdata (bra för design och utveckling).

export const config = {
  tenantId: import.meta.env.VITE_TENANT_ID as string | undefined,
  clientId: import.meta.env.VITE_CLIENT_ID as string | undefined,
  /** T.ex. "contoso.sharepoint.com:/sites/Lag" (Graph-format: värdnamn:/sökväg) */
  site: import.meta.env.VITE_SP_SITE as string | undefined,
  /**
   * Lagets brevlåda som kallelser och kontrakt skickas från (inte ledarens egen). Kräver att ledarna har
   * "Skicka som" på brevlådan och att appen har behörigheten Mail.Send.Shared. Tomt = från den inloggade.
   */
  mailFrom: (import.meta.env.VITE_MAIL_FROM as string | undefined) ?? "lagkontrakt@thhteam16.onmicrosoft.com",
  /** Cupens brevlåda: mejl till föreningarna i vår cup (Mejla föreningarna, påminnelse om betalning). Samma krav som ovan. */
  cupMailFrom: (import.meta.env.VITE_CUP_MAIL_FROM as string | undefined) ?? "thhteam16cup@thhteam16.onmicrosoft.com",
  /**
   * Cup-appens datafil (grupper, spelschema, luncher). Lagappen läser den – ändrar den aldrig –
   * så att båda apparna alltid visar samma sak.
   */
  /**
   * Vår cup: avgifterna (samma som anmälningsflödet i Power Automate räknar med) och betaluppgifterna som
   * skickas i påminnelsen om betalning.
   */
  cupPayment: {
    /** Lagavgift efter antal lag. */
    teamFee: { 1: 2500, 2: 4500, 3: 6500 } as Record<number, number>,
    perPlayer: 200,
    /** Per ledare utöver de som ingår (freeLeadersPerTeam per lag). */
    perExtraLeader: 200,
    freeLeadersPerTeam: 2,
    /** Vi själva (arrangören) betalar ingen avgift och räknas inte med i ekonomin eller påminnelserna. */
    hostClub: /^(thh\b|tyresö hanviken|hanviken)/i,
    /**
     * Betaluppgifterna ligger inte i koden (repot är publikt) utan i GitHub-variablerna VITE_CUP_SWISH,
     * VITE_CUP_CLEARING och VITE_CUP_ACCOUNT (eller .env.local). Saknas de utelämnas delen i mejlet.
     */
    swish: (import.meta.env.VITE_CUP_SWISH as string | undefined)?.replace(/\D/g, "") ?? "",
    clearing: (import.meta.env.VITE_CUP_CLEARING as string | undefined)?.trim() ?? "",
    account: (import.meta.env.VITE_CUP_ACCOUNT as string | undefined)?.trim() ?? "",
  },
  cupAppData: (import.meta.env.VITE_CUP_DATA as string | undefined) ?? "https://raw.githubusercontent.com/claessoderstrom/thhteam16cup/main/data.js",
};

export const useMockData = !config.clientId || import.meta.env.VITE_USE_MOCK === "1";

// Testdata: påhittade betaluppgifter så att påminnelsemejlet kan förhandsvisas.
if (useMockData) {
  config.cupPayment.swish ||= "1230000000";
  config.cupPayment.clearing ||= "1234-5";
  config.cupPayment.account ||= "000 000 000-0";
}

/**
 * SharePoint-listorna och deras interna kolumnnamn, avstämda mot exporten av Power Appen "Team16app"
 * (webbplatsen TyresHanvikenHockey). Interna namn skiljer sig från visningsnamnen: å/ä/ö och mellanslag
 * kodas, t.ex. "Nivå skott" = "Niv_x00e5_skott".
 *
 * Datamodellen är Power Appens: det finns ingen separat kallelselista. Listan "Matcher" har EN RAD PER
 * SPELARE OCH MATCH – en match är alla rader med samma Title (motståndaren) och Datum.
 *
 * Kolumner som är `null` finns inte i listorna idag. Skapa kolumnen i SharePoint och skriv in dess
 * interna namn här, så läser och sparar appen den.
 */
export const lists = {
  players: {
    name: "Team 16 Spelare",
    fields: {
      /** Hela namnet, "Förnamn Efternamn". */
      name: "Title",
      number: "Nummer",
      /** Beräknad kolumn (läses bara). */
      levelOverall: "Niv_x00e5__x0020__x00f6_verlag",
      /** Val-kolumner – snittet används om "Nivå överlag" saknar värde. */
      levels: ["Niv_x00e5_skridskor", "Niv_x00e5_teknik", "Niv_x00e5_skott", "Niv_x00e5_speluppfattning"],
      birthday: "F_x00f6_delsedag",
      /** Bildkolumn (läses bara). BildLink används i första hand. */
      photo: "Bild",
      photoLink: "BildLink",
      guardian1Email: "Foralder1Epost",
      guardian2Email: "Foralder2Epost",
      /** Ja = spelaren har slutat. */
      quit: "Slutat",
      /** Räknare som Power Appen höll uppdaterade – OBS: textkolumner i listan. */
      callupCount: "Antalkallelser",
      gameCount: "Antalmatcher",
      /** Målvakt/utespelare (kolumnen "position"). Namnet matchas utan hänsyn till stora/små bokstäver. */
      position: "position" as string | null,
      line: "Line",
      levelSkating: "Niv_x00e5_skridskor",
      levelTechnique: "Niv_x00e5_teknik",
      levelShooting: "Niv_x00e5_skott",
      levelGameSense: "Niv_x00e5_speluppfattning",
      contractSigned: "KontraktSignerat",
      contractSignedDate: "KontraktSigneratDatum",
      contractSignedBy: "KontraktSigneratAv",
      contractVersion: "KontraktVersion",
      contractReviewedWith: "KontraktGenomgangetMed",
      contractSentTo: "ForalderEpost",
      contractSentDate: "KontraktSkickatForalder",
      jerseyHandedOut: "TrojaUtlamnad",
      shoots: null as string | null,
      tagline: null as string | null,
    },
    /** Power Appen döljer spelare vars namn innehåller detta (t.ex. "(17)" för spelare födda 2017). */
    hideNameContaining: "(17",
  },
  /** En rad per spelare och match. */
  matchRows: {
    name: "Matcher",
    fields: {
      /** Motståndarens namn – samma som Title i listan Motståndare. */
      title: "Title",
      /** Endast datum. */
      date: "Datum",
      /** Uppslag till "Team 16 Spelare". Skrivs som SpelareLookupId via Graph. */
      player: "Spelare",
      /** Val: Ja/Nej. Power Appen sätter alltid "Ja". */
      called: "Kallad",
      /** Val: Ja/Nej/Reserv. "Ja" och "Reserv" räknas som spelad match. Ny rad får "Nej" i Power Appen. */
      answered: "Svarat",
      /**
       * Vilket lag (Lag 1, Lag 2 …) spelaren är uttagen i. Skapa en textkolumn med det här namnet i listan
       * Matcher – appen hittar den på namn eller visningsnamn. Saknas den sparas inte lagindelningen.
       */
      team: "Lag" as string | null,
      /** Matchtyp (Poolspel, Seriematch, Träningsmatch, Cup). Text- eller valkolumn med det här namnet. */
      kind: "Typ" as string | null,
    },
  },
  /** Vår egen cup: en rad per anmäld förening (fylls av anmälningsformuläret via Power Automate). */
  cup: {
    name: "THH Cup",
    fields: {
      club: "Title",
      /** Val 1–3. */
      teamCount: "Antallag",
      levels: ["Niv_x00e5_Lag1", "Niv_x00e5_Lag2", "Niv_x00e5_Lag3"],
      players: "Antalspelare",
      leaders: "Antalledare",
      allergies: "Eventuellaallergier",
      contact: "Kontakt",
      /** Länk ("mailto:adress") – skrivs så av anmälningsflödet. */
      email: "Mail",
      paid: "Betalat",
    },
  },
  /**
   * Andra föreningars cuper som laget åker på. Kolumnerna hittas på visningsnamn (eller internt namn),
   * så listan kan skapas för hand i SharePoint med de här namnen. Se README.
   */
  cups: {
    name: "Cuper",
    fields: {
      name: "Title",
      organizer: "Arrangör",
      start: "Datum",
      end: "Slutdatum",
      place: "Plats",
      link: "Länk",
      deadline: "Sista anmälan",
      fee: "Avgift",
      teams: "Antal lag",
      level: "Nivå",
      status: "Status",
      paid: "Betalat",
      notes: "Anteckningar",
    },
  },
  /**
   * Vilka ledare som har appen öppen just nu. En rad per person som uppdateras varje minut; tiden är radens
   * "Ändrad". Kolumnerna hittas på visningsnamn. Se README.
   */
  presence: {
    name: "Närvaro",
    fields: { userId: "Title", name: "Namn", email: "Epost" },
  },
  opponents: {
    name: "Motståndare",
    fields: { name: "Title", logo: "Logo" },
  },
} as const;

export const graphScopes = ["User.Read", "User.ReadBasic.All", "Sites.ReadWrite.All", "Mail.Send", ...(config.mailFrom ? ["Mail.Send.Shared"] : [])];
