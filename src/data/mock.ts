import { LIST_SPECS } from "../listSetup";
import type { Callup, CupClub, FieldValues, ListColumn, Match, Opponent, OtherCup, Player, Position, Presence } from "../types";
import type { DataSource } from "./source";
import { CONTRACT_VERSION } from "../contract";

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
    : { signed: true, signedDate: "2026-09-05", signedBy: `Förälder till ${firstName}`, version: CONTRACT_VERSION, reviewedWith: "Tränare" },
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

// Kolumner som i spelarlistan i SharePoint (förenklat) – för att prova redigeringen utan SharePoint.
const LVL = ["1", "2", "3", "4", "5"];
const COLUMNS: ListColumn[] = [
  { name: "Title", label: "Namn", type: "text", required: true, group: "spelare" },
  { name: "Nummer", label: "Nummer", type: "number", group: "spelare" },
  { name: "position", label: "Position", type: "choice", choices: ["Målvakt", "Utespelare"], group: "spelare" },
  { name: "F_x00f6_delsedag", label: "Födelsedag", type: "date", group: "spelare" },
  { name: "Line", label: "Line", type: "text", group: "spelare" },
  { name: "TrojaUtlamnad", label: "Tröja utlämnad", type: "boolean", group: "spelare" },
  { name: "Slutat", label: "Slutat", type: "boolean", group: "spelare" },
  { name: "Foralder1Epost", label: "Förälder 1 e-post", type: "text", group: "kontakt" },
  { name: "Foralder2Epost", label: "Förälder 2 e-post", type: "text", group: "kontakt" },
  { name: "KontraktSignerat", label: "Kontrakt signerat", type: "boolean", group: "kontrakt" },
  { name: "KontraktSigneratDatum", label: "Kontrakt signerat datum", type: "date", group: "kontrakt" },
  { name: "KontraktSigneratAv", label: "Signerat av", type: "text", group: "kontrakt" },
  { name: "KontraktVersion", label: "Kontraktsversion", type: "text", group: "kontrakt" },
  { name: "KontraktGenomgangetMed", label: "Genomgånget med", type: "text", group: "kontrakt" },
  { name: "ForalderEpost", label: "Kontrakt skickat till", type: "text", group: "kontrakt" },
  { name: "KontraktSkickatForalder", label: "Skickat till förälder", type: "date", group: "kontrakt" },
  { name: "Niv_x00e5_skridskor", label: "Nivå skridskor", type: "choice", choices: LVL, group: "nivaer" },
  { name: "Niv_x00e5_teknik", label: "Nivå teknik", type: "choice", choices: LVL, group: "nivaer" },
  { name: "Niv_x00e5_skott", label: "Nivå skott", type: "choice", choices: LVL, group: "nivaer" },
  { name: "Niv_x00e5_speluppfattning", label: "Nivå speluppfattning", type: "choice", choices: LVL, group: "nivaer" },
  { name: "Antalkallelser", label: "Antal kallelser", type: "text", group: "ovrigt" },
  { name: "Antalmatcher", label: "Antal matcher", type: "text", group: "ovrigt" },
];
const s = (n?: number) => (n == null ? null : String(n));
const toFields = (p: Player): FieldValues => ({
  Title: `${p.firstName} ${p.lastName}`, Nummer: p.number ?? null, position: p.position === "MV" ? "Målvakt" : "Utespelare",
  F_x00f6_delsedag: p.birthday ?? null, Line: p.line ?? null, TrojaUtlamnad: p.jerseyHandedOut ?? null, Slutat: !p.active,
  Foralder1Epost: p.guardianEmails[0] ?? null, Foralder2Epost: p.guardianEmails[1] ?? null,
  KontraktSignerat: p.contract?.signed ?? null, KontraktSigneratDatum: p.contract?.signedDate ?? null, KontraktSigneratAv: p.contract?.signedBy ?? null,
  KontraktVersion: p.contract?.version ?? null, KontraktGenomgangetMed: p.contract?.reviewedWith ?? null,
  ForalderEpost: p.contract?.sentTo ?? null, KontraktSkickatForalder: p.contract?.sentDate ?? null,
  Niv_x00e5_skridskor: s(p.levels?.skating), Niv_x00e5_teknik: s(p.levels?.technique), Niv_x00e5_skott: s(p.levels?.shooting),
  Niv_x00e5_speluppfattning: s(p.levels?.gameSense), Antalkallelser: s(p.callupCount), Antalmatcher: s(p.gameCount),
});
const applyFields = (p: Player, f: FieldValues): Player => {
  const v = { ...toFields(p), ...f };
  const n = (x: unknown) => (x == null || x === "" ? undefined : Number(x));
  const [firstName = "", ...rest] = String(v.Title ?? "").trim().split(/\s+/);
  const levels = { skating: n(v.Niv_x00e5_skridskor), technique: n(v.Niv_x00e5_teknik), shooting: n(v.Niv_x00e5_skott), gameSense: n(v.Niv_x00e5_speluppfattning) };
  const ls = Object.values(levels).filter((x): x is number => x != null);
  return {
    ...p, firstName, lastName: rest.join(" "), number: n(v.Nummer), position: v.position === "Målvakt" ? "MV" : p.position === "MV" ? "U" : p.position,
    birthday: (v.F_x00f6_delsedag as string) || undefined, line: (v.Line as string) || undefined, jerseyHandedOut: v.TrojaUtlamnad as boolean,
    active: !v.Slutat, guardianEmails: [v.Foralder1Epost, v.Foralder2Epost].filter(Boolean).map(String),
    contract: { ...p.contract, signed: v.KontraktSignerat as boolean, signedDate: (v.KontraktSigneratDatum as string) || undefined, signedBy: (v.KontraktSigneratAv as string) || undefined,
      version: (v.KontraktVersion as string) || undefined, reviewedWith: (v.KontraktGenomgangetMed as string) || undefined,
      sentTo: (v.ForalderEpost as string) || undefined, sentDate: (v.KontraktSkickatForalder as string) || undefined },
    levels, level: ls.length ? ls.reduce((a, b) => a + b, 0) / ls.length : undefined,
    callupCount: n(v.Antalkallelser), gameCount: n(v.Antalmatcher),
  };
};

// Vår cup – föreningarna som i Cup-appen; kontakter, allergier och betalningar är påhittade.
// Knivsta har avsiktligt fel antal spelare så att synk-kontrollen syns i testläget.
const LM = "Lätt/Medel", SV = "Svår";
const CUP: [string, string[], number, boolean, string?][] = [
  ["THH", [LM, LM, SV], 20, false],
  ["Väsby Hockey", [LM, LM], 15, true, "Nötter"],
  ["Vallentuna Hockey", [LM, LM], 16, false],
  ["FOC Farsta", [LM], 9, true],
  ["Djurgårdens IF", [LM], 9, false, "Laktos (1 spelare)"],
  ["Haninge Anchors", [LM, SV], 14, true],
  ["Viggbyholm", [LM, SV], 14, true, "Gluten"],
  ["Järna SK", [SV, LM, LM], 22, false],
  ["Knivsta Spartans", [LM], 12, true],
];
let cupClubs: CupClub[] = CUP.map(([name, levels, players, paid, allergies], i) => ({
  id: `c${i + 1}`, name, teamCount: levels.length, levels, paid, allergies,
  players: String(players), leaders: String(2 + (i % 2)),
  contact: `${["Anna", "Mats", "Lena", "Johan", "Karin", "Erik", "Sofia", "Peter", "Maria", "Anders"][i % 10]} Exempel`, email: `cup.${i + 1}@example.com`,
}));

// Andra cuper – påhittade, med datum räknade från idag så att testläget alltid ser aktuellt ut.
const dayFromNow = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("sv-SE"); };
let otherCups: OtherCup[] = [
  { id: "oc1", name: "Vinterpucken", organizer: "Nordviks HC", start: dayFromNow(30), end: dayFromNow(31), place: "Nordviks ishall",
    link: "https://example.com/vinterpucken", deadline: dayFromNow(6), fee: "2 800 kr/lag", teams: 2, level: "1 Svår, 1 Lätt/Mellan", status: "Intresse", paid: false },
  { id: "oc2", name: "Sportlovscupen", organizer: "Sjöstads IF", start: dayFromNow(58), place: "Sjöstadshallen",
    deadline: dayFromNow(20), fee: "2 500 kr/lag", teams: 1, level: "Lätt/Mellan", status: "Anmäld", paid: false, notes: "Fakturan kommer i januari." },
  { id: "oc3", name: "Granby Easter Cup", organizer: "Granby IK", start: dayFromNow(110), end: dayFromNow(112), place: "Granby",
    deadline: dayFromNow(45), fee: "4 500 kr/lag inkl. boende", teams: 1, level: "Svår", status: "Bekräftad", paid: true },
  { id: "oc4", name: "Höstcupen", organizer: "Bergsjö Hockey", start: dayFromNow(-60), place: "Bergsjö", teams: 2, status: "Bekräftad", paid: true },
  { id: "oc5", name: "Lövsta Open", organizer: "Lövsta HC", start: dayFromNow(80), deadline: dayFromNow(-2), status: "Avböjd", paid: false, notes: "Krockar med seriematch." },
];

// Närvaro – några påhittade ledare som har appen öppen (en var inne för en stund sedan och räknas inte).
const minutesAgo = (n: number) => new Date(Date.now() - n * 60000).toISOString();
const PRESENCE: Presence[] = [
  { id: "u1", name: "Anna Lindqvist", email: "anna.lindqvist@example.com", lastSeen: minutesAgo(0) },
  { id: "u2", name: "Johan Berg", email: "johan.berg@example.com", lastSeen: minutesAgo(1) },
  { id: "u3", name: "Sara Ek", email: "sara.ek@example.com", lastSeen: minutesAgo(2) },
  { id: "u4", name: "Mikael Holm", email: "mikael.holm@example.com", lastSeen: minutesAgo(25) },
];

/** Testdata för Admin-sidan: Cuper finns, Närvaro saknas och Matcher saknar Typ. */
const mockColumns: Record<string, string[]> = {
  Cuper: LIST_SPECS[0].columns.map((c) => c.display),
  Matcher: ["Lag"],
};

export const mockSource: DataSource = {
  kind: "mock",
  setupStatus: () => delay(LIST_SPECS.map((spec) => {
    const missing = spec.columns.filter((c) => !(mockColumns[spec.name] ?? []).includes(c.display)).map((c) => c.display);
    return { name: spec.name, exists: spec.name in mockColumns, missing, settingsUrl: spec.name in mockColumns ? "#" : undefined };
  })),
  setupList: (name) => { mockColumns[name] = LIST_SPECS.find((s) => s.name === name)!.columns.map((c) => c.display); return delay(undefined); },
  listPlayers: () => delay(players),
  async savePlayer(p) {
    const i = players.findIndex((x) => x.id === p.id);
    if (i >= 0) players[i] = p; else players.push({ ...p, id: `p${players.length + 1}` });
    return delay(p);
  },
  playerColumns: () => delay(COLUMNS),
  async getPlayerFields(id) {
    const p = players.find((x) => x.id === id);
    return delay(p ? toFields(p) : {});
  },
  async savePlayerFields(id, fields) {
    const i = players.findIndex((x) => x.id === id);
    if (i >= 0) { players[i] = applyFields(players[i], fields); return delay(id); }
    const p = applyFields({ id: `p${players.length + 1}`, firstName: "", lastName: "", position: "U", guardianEmails: [], active: true }, fields);
    players.push(p);
    return delay(p.id);
  },
  async updatePlayerRaw(id, fields) {
    const i = players.findIndex((x) => x.id === id);
    // Datum/tid kommer som ISO – testdatan håller bara datumet.
    const f = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) ? new Date(v).toLocaleDateString("sv-SE") : v])) as FieldValues;
    if (i >= 0) players[i] = applyFields(players[i], f);
    await delay(null);
  },
  listMatches: () => delay(matches),
  async saveMatch(m) {
    const i = matches.findIndex((x) => x.id === m.id);
    const saved = i >= 0 ? m : { ...m, id: `m${matches.length + 1}` };
    if (i >= 0) matches[i] = saved; else matches.push(saved);
    return delay(saved);
  },
  listOpponents: () => delay(opponents),
  listCupClubs: () => delay(cupClubs),
  cupChoices: () => delay({ teamCount: ["1", "2", "3"], level: ["Lätt/Medel", "Svår"] }),
  async saveCupClub(id, changes) {
    const i = cupClubs.findIndex((c) => c.id === id);
    if (i >= 0) { cupClubs[i] = { ...cupClubs[i], ...changes }; return delay(id); }
    const c: CupClub = { id: `c${Date.now()}`, name: "", teamCount: 1, levels: [], paid: false, ...changes };
    cupClubs.push(c);
    return delay(c.id);
  },
  heartbeat: () => delay(undefined),
  listPresence: () => delay([
    { id: "me", name: "Testledare", email: "testledare@example.com", lastSeen: new Date().toISOString(), me: true },
    ...PRESENCE.map((p, i) => ({ ...p, lastSeen: i < 3 ? new Date(Date.now() - i * 40000).toISOString() : p.lastSeen })),
  ]),
  userPhoto: () => Promise.resolve(undefined),
  listCups: () => delay(otherCups.map((c) => ({ ...c }))),
  async saveCup(c) {
    const id = c.id === "new" ? `oc${Date.now()}` : c.id;
    otherCups = [...otherCups.filter((x) => x.id !== id), { ...c, id }];
    return delay(id);
  },
  async deleteCup(id) { otherCups = otherCups.filter((c) => c.id !== id); await delay(null); },
  async deleteCupClub(id) { cupClubs = cupClubs.filter((c) => c.id !== id); await delay(null); },
  matchColumns: () => delay({ team: true, kind: true }),
  listAllCallups: () => delay(callups),
  listCallups: (matchId) => delay(callups.filter((c) => c.matchId === matchId)),
  async saveCallups({ id: matchId }, list) {
    callups = callups.filter((c) => c.matchId !== matchId).concat(list.map((c, i) => ({ ...c, id: `${matchId}-${i}` })));
    return delay(callups.filter((c) => c.matchId === matchId));
  },
};
