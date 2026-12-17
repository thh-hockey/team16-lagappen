import type { Player } from "./types";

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
