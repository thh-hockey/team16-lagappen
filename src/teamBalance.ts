import type { Player, TeamLevel } from "./types";

/** Snittnivå för spelare med känd nivå (undefined om ingen har nivå). */
export const averageLevel = (players: Player[]) => {
  const known = players.map((p) => p.level).filter((l): l is number => l != null);
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : undefined;
};
export const strength = (team: Player[]) => team.reduce((s, p) => s + (p.level ?? 3), 0);

/**
 * Delar upp spelare i N jämna lag. Målvakter först, sedan backar och forwards – starkast först.
 * Varje spelare går till det lag som har minst av spelarens position, vid lika: minst antal spelare,
 * vid lika: lägst sammanlagd nivå. Ger jämna lag både i antal, positioner och styrka.
 */
export function balanceTeams(players: Player[], teamCount: number): Player[][] {
  const teams: Player[][] = Array.from({ length: teamCount }, () => []);
  for (const pos of ["MV", "U", "B", "F"] as const) {
    const group = players.filter((p) => p.position === pos).sort((a, b) => (b.level ?? 3) - (a.level ?? 3) || Math.random() - 0.5);
    for (const p of group) {
      const count = (t: Player[]) => t.filter((x) => x.position === pos).length;
      const target = [...teams].sort((a, b) => count(a) - count(b) || a.length - b.length || strength(a) - strength(b))[0];
      target.push(p);
    }
  }
  return teams;
}

/** Antal spelare som läggs i ett Svår-lag vid automatisk fördelning (inklusive målvakt). */
export const HARD_TEAM_SIZE = 10;

const byLevel = (a: Player, b: Player) => (b.level ?? 3) - (a.level ?? 3);

/**
 * Fördelar efter lagens svårighetsgrad: varje Svår-lag får de bästa spelarna (HARD_TEAM_SIZE st, varav
 * bästa målvakten), resten delas jämnt mellan övriga lag. Utan Svår-lag: jämn fördelning som förut.
 * Finns inga övriga lag blir de som inte får plats kvar som ej uttagna.
 */
export function splitByLevel(players: Player[], levels: TeamLevel[]): Player[][] {
  const hard = levels.flatMap((l, i) => (l === "Svår" ? [i] : []));
  const rest = levels.flatMap((l, i) => (l === "Svår" ? [] : [i]));
  const out: Player[][] = levels.map(() => []);
  if (!hard.length) {
    balanceTeams(players, levels.length).forEach((t, i) => (out[i] = t));
    return out;
  }
  const goalies = players.filter((p) => p.position === "MV").sort(byLevel);
  const skaters = players.filter((p) => p.position !== "MV").sort(byLevel);
  const hardPool = [...goalies.slice(0, hard.length), ...skaters.slice(0, (HARD_TEAM_SIZE - 1) * hard.length)];
  const leftover = players.filter((p) => !hardPool.includes(p));
  balanceTeams(hardPool, hard.length).forEach((t, i) => (out[hard[i]] = t));
  if (rest.length) balanceTeams(leftover, rest.length).forEach((t, i) => (out[rest[i]] = t));
  return out;
}

/** "Lag 2 · Svår" – sparas så i kolumnen Lag, så att nivån följer med utan egen kolumn. */
export const teamLabel = (index: number, level: TeamLevel) => `Lag ${index + 1}${level ? ` · ${level}` : ""}`;

export function parseTeam(label: string): { index: number; level: TeamLevel } {
  const m = label.match(/^Lag\s*(\d+)\s*(?:[·\-–:]\s*(.+))?$/i);
  const level = (m?.[2]?.trim() ?? "") as TeamLevel;
  return { index: m ? Math.max(0, Number(m[1]) - 1) : 0, level: (["Svår", "Lätt/Mellan"] as TeamLevel[]).includes(level) ? level : "" };
}
