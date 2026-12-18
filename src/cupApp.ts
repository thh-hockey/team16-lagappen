import JSON5 from "json5";
import { config } from "./config";
import type { CupClub } from "./types";

/**
 * Läser Cup-appens datafil (data.js i Cup-appens repo). Filen är JavaScript (`window.CUP = {…}`) men
 * innehållet är ett rent objekt, så det tolkas som JSON5 – ingen kod från filen körs här.
 * Lagappen ändrar aldrig något i Cup-appen.
 */

export type CupAppGame = [plan: number, group: string, home: string, away: string];
export type CupAppEvent =
  | { type: "round"; no: number; start: string; end: string; games: CupAppGame[] }
  | { type: "resurface" | "puck"; start: string; end: string }
  | { type: "lunch"; start: string; teams: [string, string | null][] };

export interface CupAppData {
  name: string;
  date: string;
  appUrl?: string;
  venue?: { name?: string; address?: string };
  clubPlayers: Record<string, number>;
  lockerRooms: Record<string, string | null>;
  rules: string[];
  groups: Record<string, { name: string; short: string; level: string }>;
  teams: Record<string, { club: string; team: string; group: string }>;
  schedule: CupAppEvent[];
}

export function parseCupApp(js: string): CupAppData {
  const from = js.indexOf("{"), to = js.lastIndexOf("}");
  if (from < 0 || to < from) throw new Error("Cup-appens datafil har okänt format.");
  const d = JSON5.parse(js.slice(from, to + 1)) as Partial<CupAppData>;
  if (!d.teams || !d.groups || !Array.isArray(d.schedule)) throw new Error("Cup-appens datafil saknar lag, grupper eller schema.");
  return { clubPlayers: {}, lockerRooms: {}, rules: [], name: "THH Team 16 Cup", date: "", ...d } as CupAppData;
}

export async function loadCupApp(): Promise<CupAppData> {
  const res = await fetch(config.cupAppData, { cache: "no-cache" });
  if (!res.ok) throw new Error(`Kunde inte hämta Cup-appens data (${res.status}).`);
  return parseCupApp(await res.text());
}

/** "Lag 2" → 2 */
export const teamNr = (team: string) => parseInt(team.replace(/\D+/g, ""), 10) || 1;
export const isHardLevel = (level?: string) => /sv[aå]r/i.test(level ?? "");
export const teamLabel = (d: CupAppData, id: string) => {
  const t = d.teams[id];
  return t ? `${t.club} ${t.team}` : id;
};

/** Jämför föreningsnamn löst: "Väsby" = "Väsby Hockey", "Djurgården" ≈ "Djurgårdens IF". */
const norm = (s: string) => s.toLowerCase().normalize("NFC")
  .replace(/\b(hockey|hockeyklubb|hk|if|ik|sk|hc|hf)\b/g, "").replace(/[^a-zåäö0-9]/g, "");
export function sameClub(a: string, b: string) {
  const x = norm(a), y = norm(b);
  return !!x && !!y && (x === y || x.startsWith(y) || y.startsWith(x));
}

/** Cup-appens klubb för en förening i anmälningslistan (eller undefined). */
export function cupAppClub(d: CupAppData, name: string) {
  const clubs = [...new Set(Object.values(d.teams).map((t) => t.club))];
  return clubs.find((c) => c === name) ?? clubs.find((c) => sameClub(c, name));
}

/** Föreningens lag i Cup-appen: lagnummer → grupp. */
export function cupAppTeams(d: CupAppData, club: string) {
  return Object.entries(d.teams).filter(([, t]) => t.club === club)
    .map(([id, t]) => ({ id, nr: teamNr(t.team), group: t.group, level: d.groups[t.group]?.level ?? "" }))
    .sort((a, b) => a.nr - b.nr);
}

/** Skillnader mellan anmälningslistan och Cup-appen, som text att visa ledarna. */
export function syncIssues(d: CupAppData, clubs: CupClub[]): string[] {
  const out: string[] = [];
  const matched = new Set<string>();
  for (const c of clubs) {
    const club = cupAppClub(d, c.name);
    if (!club) { out.push(`${c.name} finns i anmälningslistan men inte i Cup-appen.`); continue; }
    matched.add(club);
    const ts = cupAppTeams(d, club);
    if (ts.length !== c.teamCount) out.push(`${c.name}: ${c.teamCount} lag i listan, ${ts.length} i Cup-appen.`);
    for (const t of ts) {
      const lvl = c.levels[t.nr - 1];
      if (lvl && t.level && isHardLevel(lvl) !== isHardLevel(t.level)) out.push(`${c.name} Lag ${t.nr}: ${lvl} i listan, ${t.level} i Cup-appen.`);
    }
    const p = d.clubPlayers[club], lp = parseInt(c.players ?? "", 10);
    if (p != null && Number.isFinite(lp) && p !== lp) out.push(`${c.name}: ${lp} spelare i listan, ${p} i Cup-appen.`);
  }
  for (const club of new Set(Object.values(d.teams).map((t) => t.club))) {
    if (!matched.has(club)) out.push(`${club} finns i Cup-appen men inte i anmälningslistan.`);
  }
  return out;
}
