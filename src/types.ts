/** MV = målvakt, U = utespelare (listan skiljer inte på back och forward), B/F om det anges. */
export type Position = "MV" | "U" | "B" | "F";

export const POSITION_LABEL: Record<Position, string> = {
  MV: "Målvakt",
  U: "Utespelare",
  B: "Back",
  F: "Forward",
};

export const POSITION_ORDER: Position[] = ["MV", "U", "B", "F"];

/** Nivåer per område (från val-kolumnerna). */
export interface Levels {
  skating?: number;
  technique?: number;
  shooting?: number;
  gameSense?: number;
}

/** Kontraktsuppgifter från spelarlistan. */
export interface Contract {
  signed?: boolean;
  signedDate?: string; // ÅÅÅÅ-MM-DD
  signedBy?: string;
  version?: string;
  reviewedWith?: string;
  sentTo?: string;
  sentDate?: string; // ÅÅÅÅ-MM-DD
}

export interface Player {
  id: string;
  firstName: string;
  lastName: string;
  number?: number;
  position: Position;
  /** Nivå 1–5, används för att balansera lag. */
  level?: number;
  shoots?: "V" | "H";
  birthYear?: number;
  photoUrl?: string;
  /** Vårdnadshavarnas e-post – används för kallelser. */
  guardianEmails: string[];
  active: boolean;
  /** Fritext som visas på idolkortet ("Favoritspelare", "Styrka" …). */
  tagline?: string;
  /** Räknare från spelarlistan. */
  callupCount?: number;
  gameCount?: number;
  /** ÅÅÅÅ-MM-DD */
  birthday?: string;
  levels?: Levels;
  contract?: Contract;
  jerseyHandedOut?: boolean;
  line?: string;
}

export type MatchKind = "Poolspel" | "Seriematch" | "Träningsmatch" | "Cup";

/** Poolspel, cup och träningsmatch är flera korta matcher – namnet är platsen/arrangören, inte en motståndare. */
export const isEvent = (k: MatchKind) => k !== "Seriematch";

/** Svårighetsgrad för ett lag i poolspel/cup. "" = ingen angiven. */
export type TeamLevel = "Svår" | "Lätt/Mellan" | "";
export const TEAM_LEVELS: TeamLevel[] = ["Svår", "Lätt/Mellan"];

export interface Match {
  id: string;
  title: string;
  kind: MatchKind;
  opponent?: string;
  date: string; // ISO
  meetTime?: string; // "HH:MM"
  venue?: string;
  notes?: string;
}

export type CallupStatus = "Kallad" | "Kommer" | "Kan inte" | "Reserv";

export interface Callup {
  id: string;
  matchId: string;
  playerId: string;
  team: string; // "Lag 1", "Lag 2" …
  status: CallupStatus;
}

export interface Opponent {
  name: string;
  logoUrl?: string;
}

export interface PlayerStats {
  games: number;
  goals: number;
  assists: number;
  buddyAwards: number; // "Lagets kompis"
}

/** En redigerbar kolumn i spelarlistan – läses från listans kolumndefinitioner, så nya kolumner kommer med automatiskt. */
export interface ListColumn {
  name: string;
  label: string;
  type: "text" | "note" | "number" | "boolean" | "choice" | "date" | "datetime";
  choices?: string[];
  /** Valkolumn där man även får skriva eget värde. */
  freeText?: boolean;
  required?: boolean;
  description?: string;
  /** Var i formuläret: nivåer visas och ändras bara av isledare. */
  group: "spelare" | "kontakt" | "kontrakt" | "nivaer" | "ovrigt";
}

/** Råa kolumnvärden för en rad, i formulärets format (datum ÅÅÅÅ-MM-DD, tal som tal, ja/nej som boolean). */
export type FieldValues = Record<string, string | number | boolean | null>;

/** En anmäld förening i vår egen cup (listan "THH Cup", fylls av anmälningsformuläret). */
export interface CupClub {
  id: string;
  name: string;
  /** Antal anmälda lag (1–3). */
  teamCount: number;
  /** Nivå per lag, t.ex. "Svår" – index 0 = Lag 1. */
  levels: (string | undefined)[];
  players?: string;
  leaders?: string;
  allergies?: string;
  contact?: string;
  email?: string;
  paid: boolean;
}

/** Status för en cup som laget åker på. */
export type CupStatus = "Intresse" | "Anmäld" | "Bekräftad" | "Avböjd";
export const CUP_STATUSES: CupStatus[] = ["Intresse", "Anmäld", "Bekräftad", "Avböjd"];

/** En annan förenings cup (listan "Cuper"). Datum som ÅÅÅÅ-MM-DD. */
export interface OtherCup {
  id: string;
  name: string;
  organizer?: string;
  start?: string;
  end?: string;
  place?: string;
  link?: string;
  deadline?: string;
  fee?: string;
  teams?: number;
  level?: string;
  status: CupStatus;
  paid: boolean;
  notes?: string;
}

/** Någon som har appen öppen just nu (listan "Närvaro"). */
export interface Presence {
  /** Användarens id i Entra. */
  id: string;
  name: string;
  email: string;
  /** ISO-tid då appen senast hörde av sig. */
  lastSeen: string;
  /** Den inloggade själv. */
  me?: boolean;
}
