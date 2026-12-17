import type { Callup, Match, Opponent, Player, Position } from "../types";
import type { DataSource } from "./source";

// Påhittade testspelare – inga riktiga barn.
const NAMES: [string, string, Position, number][] = [
  ["Alva", "Berg", "MV", 3], ["Elis", "Lund", "MV", 4], ["Nils", "Holm", "B", 4], ["Saga", "Ek", "B", 3],
  ["Viggo", "Strand", "B", 5], ["Ines", "Dahl", "B", 2], ["Malte", "Sjö", "B", 3], ["Leo", "Falk", "F", 5],
  ["Ebba", "Vik", "F", 4], ["Otto", "Ros", "F", 3], ["Tyra", "Lind", "F", 2], ["Hugo", "Borg", "F", 4],
  ["Wilma", "Ås", "F", 3], ["Melvin", "Nord", "F", 5], ["Stella", "Hed", "F", 2], ["Sixten", "Mark", "F", 3],
  ["Ella", "Brink", "F", 4], ["Love", "Sand", "B", 3], ["Nova", "Fors", "F", 3], ["Charlie", "Ström", "B", 4],
];
const NUMBERS = [1, 30, 16, 23, 25, 37, 44, 51, 58, 65, 72, 79, 86, 93, 4, 11, 18, 39, 32, 7];
const TAGLINES = ["Snabbast på skridskorna", "Aldrig ger upp", "Passningsgeni", "Lagets energi", "Skott som en kanon", "Stenhård i försvaret", "Alltid glad i omklädningsrummet"];

const players: Player[] = NAMES.map(([firstName, lastName, position, level], i) => ({
  id: `p${i + 1}`,
  firstName,
  lastName,
  position,
  level,
  number: NUMBERS[i],
  shoots: i % 3 ? "V" : "H",
  birthYear: 2016,
  guardianEmails: [`${firstName.toLowerCase()}.forälder@example.com`],
  active: true,
  tagline: TAGLINES[i % TAGLINES.length],
  birthday: `2016-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 27) + 1).padStart(2, "0")}`,
  gameCount: (i * 7) % 13,
  callupCount: ((i * 7) % 13) + 2,
  levels: { skating: ((level + i) % 5) + 1, technique: level, shooting: ((level + 2 * i) % 5) + 1, gameSense: Math.max(1, level - 1) },
  contract: i % 4 === 3
    ? { signed: false, sentDate: "2026-09-02", sentTo: `${firstName.toLowerCase()}.forälder@example.com` }
    : { signed: true, signedDate: "2026-09-05", signedBy: `Förälder till ${firstName}`, version: "2", reviewedWith: "Tränare" },
  jerseyHandedOut: i % 5 !== 0,
}));

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
};

const matches: Match[] = [
  { id: "m1", title: "Poolspel Stockholm Syd", kind: "Poolspel", date: day(5), meetTime: "08:15", venue: "Fontanahallen, Tyresö", notes: "Två lag anmälda. Ta med hemma- och bortatröja." },
  { id: "m2", title: "THH – Huddinge IK", kind: "Seriematch", opponent: "Huddinge IK", date: day(11), meetTime: "10:00", venue: "Fontanahallen, Tyresö" },
  { id: "m3", title: "THH Team 16 Cup", kind: "Cup", date: "2027-01-09T08:00:00.000Z", meetTime: "07:30", venue: "Fontanahallen, Tyresö", notes: "Tre THH-lag. Lag 1 grupp B, Lag 2 grupp A, Lag 3 grupp C." },
];

const opponents: Opponent[] = ["Huddinge IK", "Haninge Anchors", "Nacka HK", "Hammarby IF"].map((name) => ({ name }));

// Några spelade matcher bakåt i tiden, så att statistiken har något att visa.
const past: Match[] = [
  { id: "m4", title: "Poolspel Nacka", kind: "Poolspel", date: day(-30) },
  { id: "m5", title: "THH – Haninge Anchors", kind: "Seriematch", opponent: "Haninge Anchors", date: day(-23) },
  { id: "m6", title: "Träningsmatch Hammarby", kind: "Träningsmatch", date: day(-16) },
  { id: "m7", title: "Poolspel Huddinge", kind: "Poolspel", date: day(-9) },
];
matches.push(...past);
let callups: Callup[] = past.flatMap((m, mi) =>
  players
    .filter((p, pi) => p.active && (m.kind !== "Seriematch" || pi % 3 !== 1))
    .map((p, pi) => {
      const declined = (pi * 7 + mi * 3) % 9 === 0;
      return { id: `${m.id}-${p.id}`, matchId: m.id, playerId: p.id, team: declined ? "" : `Lag ${(pi % 2) + 1}`, status: declined ? "Kan inte" : "Kommer" } as Callup;
    }));
const delay = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 120));

export const mockSource: DataSource = {
  kind: "mock",
  listPlayers: () => delay(players),
  async savePlayer(p) {
    const i = players.findIndex((x) => x.id === p.id);
    if (i >= 0) players[i] = p; else players.push({ ...p, id: `p${players.length + 1}` });
    return delay(p);
  },
  listMatches: () => delay(matches),
  async saveMatch(m) {
    const i = matches.findIndex((x) => x.id === m.id);
    const saved = i >= 0 ? m : { ...m, id: `m${matches.length + 1}` };
    if (i >= 0) matches[i] = saved; else matches.push(saved);
    return delay(saved);
  },
  listOpponents: () => delay(opponents),
  matchColumns: () => delay({ team: true, kind: true }),
  listAllCallups: () => delay(callups),
  listCallups: (matchId) => delay(callups.filter((c) => c.matchId === matchId)),
  async saveCallups({ id: matchId }, list) {
    callups = callups.filter((c) => c.matchId !== matchId).concat(list.map((c, i) => ({ ...c, id: `${matchId}-${i}` })));
    return delay(callups.filter((c) => c.matchId === matchId));
  },
};
