export type Position = "MV" | "B" | "F";

export const POSITION_LABEL: Record<Position, string> = {
  MV: "Målvakt",
  B: "Back",
  F: "Forward",
};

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
}

export type MatchKind = "Poolspel" | "Seriematch" | "Träningsmatch" | "Cup";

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
