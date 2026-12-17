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
