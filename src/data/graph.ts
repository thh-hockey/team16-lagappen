import { currentUser, currentUserId, getGraphToken, getTokenSilent } from "../auth";
import { config, lists } from "../config";
import type { CupClub, CupStatus, FieldValues, ListColumn, Callup, Match, Opponent, OtherCup, Player, Presence } from "../types";
import { CUP_STATUSES } from "../types";
import { ListMissingError } from "./source";
import { columnDefinition, hasColumn, LIST_SPECS, type ListStatus } from "../listSetup";
import { LOGO_CID, mailLayout } from "../mailLayout";
import { CUP_ICON_CID, CUP_LOGO_CID } from "../cupMail";
import type { DataSource } from "./source";

// SharePoint-listorna via Microsoft Graph:
//   GET  /sites/{site}/lists/{list}/items?expand=fields
//   POST /sites/{site}/lists/{list}/items            { fields }
//   PATCH /sites/{site}/lists/{list}/items/{id}/fields { ... }
//   DELETE /sites/{site}/lists/{list}/items/{id}

const GRAPH = "https://graph.microsoft.com/v1.0";
let siteId: string | null = null;

async function graph<T>(path: string, init: RequestInit = {}, extraScopes: string[] = []): Promise<T> {
  const token = await getGraphToken(extraScopes);
  const res = await fetch(GRAPH + path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "HonorNonIndexedQueriesWarningMayFailRandomly", ...init.headers },
  });
  if (!res.ok) throw new Error(`Graph ${res.status}: ${await res.text()}`);
  // sendMail svarar 202 utan innehåll – tolka bara JSON när det finns något att tolka.
  const text = res.status === 204 ? "" : await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

async function site() {
  if (!siteId) {
    if (!config.site) throw new Error("VITE_SP_SITE saknas.");
    siteId = (await graph<{ id: string }>(`/sites/${config.site}`)).id;
  }
  return siteId;
}

type Item = { id: string; fields: Record<string, unknown> };

async function allItems(list: string, filter?: string): Promise<Item[]> {
  let url: string | null = `/sites/${await site()}/lists/${encodeURIComponent(list)}/items?expand=fields&$top=500${filter ? `&$filter=${encodeURIComponent(filter)}` : ""}`;
  const out: Item[] = [];
  while (url) {
    const page: { value: Item[]; "@odata.nextLink"?: string } = await graph(url);
    out.push(...page.value);
    url = page["@odata.nextLink"]?.replace(GRAPH, "") ?? null;
  }
  return out;
}

async function upsert(list: string, id: string | undefined, fields: Record<string, unknown>): Promise<string> {
  const base = `/sites/${await site()}/lists/${encodeURIComponent(list)}/items`;
  if (id && !id.startsWith("new")) {
    await graph(`${base}/${id}/fields`, { method: "PATCH", body: JSON.stringify(fields) });
    return id;
  }
  return (await graph<Item>(base, { method: "POST", body: JSON.stringify({ fields }) })).id;
}

// --- Mappning mellan listkolumner och appens typer -------------------------------------------

const P = lists.players.fields, R = lists.matchRows.fields, O = lists.opponents.fields;
const str = (v: unknown) => (v == null || v === "" ? undefined : String(v));
/** Plockar ut ett tal ur t.ex. "3", "3,5", "3.25000000000000" eller "float;#3.25". */
const num = (v: unknown) => {
  if (typeof v === "number") return v;
  const m = str(v)?.match(/-?\d+(?:[.,]\d+)?/);
  return m ? Number(m[0].replace(",", ".")) : undefined;
};
/**
 * Bildadress ur en bild-, länk- eller textkolumn. Bildkolumner är JSON. Bilder som laddats upp i nyare
 * SharePoint (och från Power Apps) sparas som bilagor till raden – då finns bara filnamnet, och adressen
 * blir {listans adress}/Attachments/{rad-id}/{filnamn}.
 */
const photo = (v: unknown, attachments?: string): string | undefined => {
  if (!v) return undefined;
  if (typeof v === "string") {
    if (!v.startsWith("{")) return v;
    try {
      const j = JSON.parse(v) as { serverUrl?: string; serverRelativeUrl?: string; fileName?: string };
      if (j.serverUrl && j.serverRelativeUrl) return j.serverUrl + j.serverRelativeUrl;
      if (j.fileName && attachments) return `${attachments}/${j.fileName}`;
    } catch { /* inte JSON */ }
    console.warn("Team 16: okänt bildvärde:", v.slice(0, 300));
    return undefined;
  }
  return (v as { Url?: string }).Url;
};

const listUrls = new Map<string, Promise<string>>();
/** Listans adress, t.ex. https://…/sites/X/Lists/Team 16 Spelare – behövs för bilder som ligger som bilagor. */
const listUrl = (list: string) => {
  if (!listUrls.has(list)) listUrls.set(list, (async () =>
    decodeURI((await graph<{ webUrl: string }>(`/sites/${await site()}/lists/${encodeURIComponent(list)}?$select=webUrl`)).webUrl))());
  return listUrls.get(list)!;
};
/** Datumkolumner kommer som UTC (midnatt svensk tid = 23:00 dagen före) – räkna om till lokalt datum. */
const ymd = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString("sv-SE") : "");
const spDate = (day: string) => `${day}T00:00:00Z`;
/** Kolumnvärde där namnet matchas utan hänsyn till stora/små bokstäver (för kolumner som lagts till i efterhand). */
const field = (f: Record<string, unknown>, col: string | null) => {
  if (!col) return undefined;
  if (col in f) return f[col];
  const key = Object.keys(f).find((k) => k.toLowerCase() === col.toLowerCase());
  return key ? f[key] : undefined;
};
const optional = (col: string | null, f: Record<string, unknown>) => str(field(f, col));
const bool = (v: unknown) => (v == null || v === "" ? undefined : v === true || /^(ja|yes|true|1)$/i.test(String(v)));

/** "Målvakt" → MV, "Utespelare" → U, back/forward om det står så. Tomt = utespelare. */
const toPosition = (v?: string): Player["position"] =>
  !v ? "U" : /m[aå]lvakt|^mv$|goal/i.test(v) ? "MV" : /^b$|back/i.test(v) ? "B" : /^f$|forward/i.test(v) ? "F" : "U";

const toPlayer = ({ id, fields: f }: Item, listWebUrl?: string): Player => {
  const name = str(f[P.name]) ?? "";
  const [firstName = "", ...rest] = name.trim().split(/\s+/);
  const levels = P.levels.map((c) => num(f[c])).filter((n): n is number => n != null);
  const level = num(f[P.levelOverall]) ?? (levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : undefined);
  const birthday = ymd(f[P.birthday]);
  return {
    id,
    firstName,
    lastName: rest.join(" "),
    number: num(f[P.number]),
    position: toPosition(optional(P.position, f)),
    level,
    shoots: optional(P.shoots, f) as Player["shoots"],
    birthYear: birthday ? Number(birthday.slice(0, 4)) : undefined,
    photoUrl: photo(f[P.photoLink]) ?? photo(f[P.photo], listWebUrl && `${listWebUrl}/Attachments/${id}`),
    guardianEmails: [f[P.guardian1Email], f[P.guardian2Email]].flatMap((e) => (str(e) ?? "").split(/[;,\s]+/)).filter(Boolean),
    active: f[P.quit] !== true && !name.includes(lists.players.hideNameContaining),
    tagline: optional(P.tagline, f),
    callupCount: num(f[P.callupCount]),
    gameCount: num(f[P.gameCount]),
    birthday: birthday || undefined,
    line: optional(P.line, f),
    levels: {
      skating: num(f[P.levelSkating]),
      technique: num(f[P.levelTechnique]),
      shooting: num(f[P.levelShooting]),
      gameSense: num(f[P.levelGameSense]),
    },
    contract: {
      signed: bool(f[P.contractSigned]),
      signedDate: ymd(f[P.contractSignedDate]) || undefined,
      signedBy: optional(P.contractSignedBy, f),
      version: optional(P.contractVersion, f),
      reviewedWith: optional(P.contractReviewedWith, f),
      sentTo: optional(P.contractSentTo, f),
      sentDate: ymd(f[P.contractSentDate]) || undefined,
    },
    jerseyHandedOut: bool(f[P.jerseyHandedOut]),
  };
};

const fromPlayer = (p: Player) => {
  const [g1, g2, ...more] = p.guardianEmails;
  const out: Record<string, unknown> = {
    [P.name]: `${p.firstName} ${p.lastName}`.trim(),
    [P.number]: p.number ?? null,
    [P.guardian1Email]: g1 ?? null,
    [P.guardian2Email]: [g2, ...more].filter(Boolean).join("; ") || null,
    [P.quit]: !p.active,
  };
  if (P.shoots) out[P.shoots] = p.shoots ?? null;
  if (P.tagline) out[P.tagline] = p.tagline ?? null;
  return out;
};

// En match = alla rader i "Matcher" med samma Title + Datum. Id:t i appen är "Title|ÅÅÅÅ-MM-DD".
const matchKey = (title: string, day: string) => `${title}|${day}`;
const rowKey = (f: Record<string, unknown>) => matchKey(str(f[R.title]) ?? "", ymd(f[R.date]));
const splitKey = (key: string) => { const i = key.lastIndexOf("|"); return { title: key.slice(0, i), day: key.slice(i + 1) }; };
const guessKind = (t: string): Match["kind"] => (/cup/i.test(t) ? "Cup" : /pool/i.test(t) ? "Poolspel" : /träning/i.test(t) ? "Träningsmatch" : "Seriematch");

const KINDS: Match["kind"][] = ["Poolspel", "Seriematch", "Träningsmatch", "Cup"];
const toKind = (v: string | undefined, title: string) => KINDS.find((k) => k.toLowerCase() === v?.trim().toLowerCase()) ?? guessKind(title);

const toMatch = (key: string, kindValue?: string): Match => {
  const { title, day } = splitKey(key);
  return { id: key, title, opponent: title, kind: toKind(kindValue, title), date: new Date(`${day}T09:00`).toISOString() };
};

const PLAYED = ["Ja", "Reserv"];
const lookupId = (f: Record<string, unknown>) => str(f[`${R.player}LookupId`]) ?? "";

/** Svarat Ja/Reserv = med i laget. Nej (eller tomt) = kan inte – Power Appen sätter även Nej på nya rader. */
/** Kolumner som lagts till i efterhand i "Matcher" (Lag, Typ) – internt namn, eller null om de saknas. */
let matchColumnNames: Promise<{ name: string; displayName: string }[]> | null = null;
const findMatchColumn = async (wanted: string | null) => {
  if (!wanted) return null;
  matchColumnNames ??= (async () =>
    (await graph<{ value: { name: string; displayName: string }[] }>(
      `/sites/${await site()}/lists/${encodeURIComponent(lists.matchRows.name)}/columns?$select=name,displayName`)).value)().catch(() => []);
  const w = wanted.toLowerCase();
  return (await matchColumnNames).find((c) => c.name.toLowerCase() === w || c.displayName.toLowerCase() === w)?.name ?? null;
};
const findTeamColumn = () => findMatchColumn(R.team);
const findKindColumn = () => findMatchColumn(R.kind);

const toCallup = ({ id, fields: f }: Item, teamCol: string | null): Callup => {
  const answer = str(f[R.answered]);
  const playing = PLAYED.includes(answer ?? "");
  return {
    id,
    matchId: rowKey(f),
    playerId: lookupId(f),
    team: playing ? (str(teamCol ? f[teamCol] : undefined) ?? "Lag 1") : "",
    status: answer === "Reserv" ? "Reserv" : playing ? "Kommer" : "Kan inte",
  };
};

const matchRows = async (key?: string) => {
  const rows = await allItems(lists.matchRows.name);
  return key ? rows.filter((r) => rowKey(r.fields) === key) : rows;
};

const listPath = async (list: string) => `/sites/${await site()}/lists/${encodeURIComponent(list)}/items`;

/** Uppdaterar spelarlistans räknare "Antal kallelser" och "Antal matcher" som Power Appen gjorde. */
async function adjustCounters(deltas: Map<string, { callups: number; games: number }>) {
  const base = await listPath(lists.players.name);
  await Promise.all(
    [...deltas].filter(([, d]) => d.callups || d.games).map(async ([playerId, d]) => {
      const { fields: f } = await graph<Item>(`${base}/${playerId}?expand=fields`);
      await graph(`${base}/${playerId}/fields`, {
        method: "PATCH",
        body: JSON.stringify({
          [P.callupCount]: String(Math.max(0, (num(f[P.callupCount]) ?? 0) + d.callups)),
          [P.gameCount]: String(Math.max(0, (num(f[P.gameCount]) ?? 0) + d.games)),
        }),
      });
    }),
  );
}

// --- Redigering av spelare: formuläret byggs av listans egna kolumner ----------------------------

interface SpColumn {
  name: string; displayName: string; description?: string; readOnly?: boolean; hidden?: boolean; required?: boolean;
  text?: { allowMultipleLines?: boolean }; number?: object; currency?: object; boolean?: object;
  choice?: { choices?: string[]; allowTextEntry?: boolean }; dateTime?: { format?: string }; hyperlinkOrPicture?: object;
}
/** Systemkolumner och sådant som inte går att ändra via Graph (bild, uppslag, beräknade). */
const SKIP = new Set(["ContentType", "Attachments", "Edit", "LinkTitle", "LinkTitleNoMenu", "DocIcon", "ItemChildCount", "FolderChildCount", "_ComplianceFlags", "_ComplianceTag", "_ComplianceTagWrittenTime", "_ComplianceTagUserId", "_IsRecord", "AppAuthor", "AppEditor", "ComplianceAssetId", "_ColorTag"]);
const levelCols = new Set<string>([...P.levels, P.levelSkating, P.levelTechnique, P.levelShooting, P.levelGameSense, P.levelOverall]);
const groupOf = (c: SpColumn): ListColumn["group"] => {
  if (levelCols.has(c.name) || /^niv(å|a)/i.test(c.displayName)) return "nivaer";
  if (/^kontrakt/i.test(c.name) || c.name === P.contractSentTo) return "kontrakt";
  if (/epost|e-post|mail|telefon|mobil/i.test(`${c.name} ${c.displayName}`)) return "kontakt";
  if (c.name === P.callupCount || c.name === P.gameCount) return "ovrigt";
  return "spelare";
};
let playerCols: Promise<{ col: ListColumn; sp: SpColumn }[]> | null = null;
const loadPlayerColumns = () => (playerCols ??= (async () => {
  const { value } = await graph<{ value: SpColumn[] }>(`/sites/${await site()}/lists/${encodeURIComponent(lists.players.name)}/columns`);
  return value
    .filter((c) => !c.readOnly && !c.hidden && !SKIP.has(c.name) && (c.text || c.number || c.currency || c.boolean || c.choice || c.dateTime))
    .map((c) => {
      const type: ListColumn["type"] = c.boolean ? "boolean" : c.number || c.currency ? "number" : c.choice ? "choice"
        : c.dateTime ? (c.dateTime.format === "dateTime" ? "datetime" : "date") : c.text?.allowMultipleLines ? "note" : "text";
      return {
        sp: c,
        col: {
          name: c.name, label: c.name === "Title" ? "Namn" : c.displayName, type, required: c.required, description: c.description || undefined,
          choices: c.choice?.choices, freeText: c.choice?.allowTextEntry, group: groupOf(c),
        },
      };
    });
})().catch((e) => { playerCols = null; throw e; }));

const toFormValue = (v: unknown, type: ListColumn["type"]): string | number | boolean | null => {
  if (v == null || v === "") return null;
  if (type === "boolean") return v === true || /^(ja|yes|true|1)$/i.test(String(v));
  if (type === "number") return num(v) ?? null;
  if (type === "date") return ymd(v) || null;
  if (type === "datetime") { const d = new Date(String(v)); return isNaN(+d) ? null : `${d.toLocaleDateString("sv-SE")}T${d.toTimeString().slice(0, 5)}`; }
  return String(v);
};
const toSpValue = (v: FieldValues[string], type: ListColumn["type"]) => {
  if (v == null || v === "") return null;
  if (type === "date") return spDate(String(v));
  if (type === "datetime") return new Date(String(v)).toISOString();
  return v;
};

// --- Vår cup ---------------------------------------------------------------------------------

const C = lists.cup.fields;
/** Länkkolumn: Graph ger { Url, Description } – anmälningsflödet skriver "mailto:adress". */
const linkText = (v: unknown) => {
  const raw = v && typeof v === "object" ? (v as { Url?: string; Description?: string }).Url ?? (v as { Description?: string }).Description : str(v);
  return raw ? raw.replace(/^mailto:/i, "").trim() || undefined : undefined;
};
const choice = (v: unknown) => (v && typeof v === "object" ? str((v as { Value?: string }).Value) : str(v));
const toCupClub = ({ id, fields: f }: Item): CupClub => ({
  id,
  name: str(f[C.club]) ?? "",
  teamCount: num(choice(f[C.teamCount])) ?? 1,
  levels: C.levels.map((c) => choice(f[c])),
  players: str(f[C.players]),
  leaders: str(f[C.leaders]),
  allergies: str(f[C.allergies]),
  contact: str(f[C.contact]),
  email: linkText(f[C.email]),
  paid: f[C.paid] === true,
});
const fromCupClub = (c: Partial<CupClub>) => {
  const out: Record<string, unknown> = {};
  if (c.name !== undefined) out[C.club] = c.name;
  if (c.teamCount !== undefined) out[C.teamCount] = String(c.teamCount);
  c.levels?.forEach((v, i) => { out[C.levels[i]] = v || null; });
  if (c.players !== undefined) out[C.players] = c.players || null;
  if (c.leaders !== undefined) out[C.leaders] = c.leaders || null;
  if (c.allergies !== undefined) out[C.allergies] = c.allergies || null;
  if (c.contact !== undefined) out[C.contact] = c.contact || null;
  if (c.paid !== undefined) out[C.paid] = c.paid;
  return out;
};
let cupChoiceCache: Promise<{ teamCount: string[]; level: string[] }> | null = null;

export const graphSource: DataSource = {
  kind: "sharepoint",
  setupStatus: () => setupStatus(),
  setupList: (name) => setupList(name),
  async listPlayers() {
    const [items, url] = await Promise.all([allItems(lists.players.name), listUrl(lists.players.name).catch(() => undefined)]);
    const players = items.map((i) => toPlayer(i, url));
    const withField = items.filter((i) => i.fields[P.photo] || i.fields[P.photoLink]).length;
    console.info(`Team 16: ${items.length} spelare, ${withField} med bildvärde i listan, ${players.filter((p) => p.photoUrl).length} med bildadress.`);
    return players;
  },
  async savePlayer(p) { return { ...p, id: await upsert(lists.players.name, p.id, fromPlayer(p)) }; },

  async playerColumns() { return (await loadPlayerColumns()).map((c) => c.col); },

  async getPlayerFields(id) {
    const [cols, item] = await Promise.all([loadPlayerColumns(), graph<Item>(`${await listPath(lists.players.name)}/${id}?expand=fields`)]);
    return Object.fromEntries(cols.map(({ col }) => [col.name, toFormValue(item.fields[col.name], col.type)]));
  },

  async updatePlayerRaw(id, fields) { await upsert(lists.players.name, id, fields); },

  async savePlayerFields(id, fields) {
    const types = new Map((await loadPlayerColumns()).map(({ col }) => [col.name, col.type]));
    const out = Object.fromEntries(Object.entries(fields).filter(([k]) => types.has(k)).map(([k, v]) => [k, toSpValue(v, types.get(k)!)]));
    return upsert(lists.players.name, id, out);
  },

  async listMatches() {
    const [rows, kindCol] = await Promise.all([matchRows(), findKindColumn()]);
    const kinds = new Map<string, string | undefined>();
    for (const r of rows) {
      const k = rowKey(r.fields);
      if (!kinds.get(k)) kinds.set(k, kindCol ? str(r.fields[kindCol]) : undefined);
    }
    return [...kinds].map(([key, kind]) => toMatch(key, kind));
  },

  /**
   * Samling, plats och info finns inga kolumner för – de följer bara med till kallelsen. Typen sparas i
   * kolumnen Typ om den finns. En ny match blir rader i listan först när uttagningen sparas.
   */
  async saveMatch(m) {
    const day = new Date(m.date).toLocaleDateString("sv-SE");
    const key = matchKey(m.title.trim(), day);
    if (!m.id.startsWith("new")) {
      const kindCol = await findKindColumn();
      const base = await listPath(lists.matchRows.name);
      const rows = await matchRows(m.id);
      const fields: Record<string, unknown> = { [R.title]: m.title.trim(), [R.date]: spDate(day) };
      if (kindCol) fields[kindCol] = m.kind;
      const changed = (r: Item) => m.id !== key || (kindCol && str(r.fields[kindCol]) !== m.kind);
      await Promise.all(rows.filter(changed).map((r) => graph(`${base}/${r.id}/fields`, { method: "PATCH", body: JSON.stringify(fields) })));
    }
    return { ...m, title: m.title.trim(), opponent: m.title.trim(), id: key };
  },

  async listCups() {
    const cols = await cupsColumns();
    const items = await allItems(lists.cups.name);
    const f = (it: Item, k: CupsKey) => (cols[k] ? it.fields[cols[k]!] : undefined);
    return items.map((it): OtherCup => ({
      id: it.id,
      name: str(f(it, "name")) ?? "",
      organizer: str(f(it, "organizer")), place: str(f(it, "place")), fee: str(f(it, "fee")),
      level: str(f(it, "level")), notes: str(f(it, "notes")),
      link: linkText(f(it, "link")),
      start: ymd(f(it, "start")) || undefined, end: ymd(f(it, "end")) || undefined, deadline: ymd(f(it, "deadline")) || undefined,
      teams: num(f(it, "teams")),
      status: CUP_STATUSES.find((s) => s.toLowerCase() === str(f(it, "status"))?.toLowerCase()) ?? "Intresse",
      paid: bool(f(it, "paid")) ?? false,
    }));
  },

  async saveCup(c) {
    const cols = await cupsColumns();
    const types = await cupsColumnTypes();
    const out: Record<string, unknown> = {};
    const put = (k: CupsKey, v: unknown) => { if (cols[k]) out[cols[k]!] = v; };
    const day = (d?: string) => (d ? spDate(d) : null);
    put("name", c.name.trim());
    put("organizer", c.organizer || null); put("place", c.place || null); put("fee", c.fee || null);
    put("level", c.level || null); put("notes", c.notes || null);
    put("start", day(c.start)); put("end", day(c.end)); put("deadline", day(c.deadline));
    put("teams", c.teams ?? null);
    put("status", c.status as CupStatus);
    put("paid", types.get(cols.paid ?? "") === "boolean" ? c.paid : c.paid ? "Ja" : "Nej");
    if (cols.link) out[cols.link] = types.get(cols.link) === "hyperlink" ? (c.link ? { Url: c.link, Description: c.link } : null) : c.link || null;
    return upsert(lists.cups.name, c.id === "new" ? undefined : c.id, out);
  },

  async heartbeat() {
    const id = currentUserId(), user = currentUser();
    if (!id || !user) return;
    const cols = await presenceColumns();
    const fields: Record<string, unknown> = { Title: id };
    if (cols.name) fields[cols.name] = user.name;
    if (cols.email) fields[cols.email] = user.email;
    myPresenceItem ??= (await presenceItems()).find((it) => it.fields.Title === id)?.id;
    try {
      myPresenceItem = await upsert(lists.presence.name, myPresenceItem, fields);
    } catch (e) {
      // Raden kan ha tagits bort – skapa en ny nästa gång.
      myPresenceItem = undefined;
      throw e;
    }
  },

  async listPresence() {
    const cols = await presenceColumns();
    const me = currentUserId();
    return (await presenceItems()).map((it): Presence => ({
      id: str(it.fields.Title) ?? "",
      name: (cols.name && str(it.fields[cols.name])) || "",
      email: (cols.email && str(it.fields[cols.email])) || "",
      lastSeen: it.lastModifiedDateTime,
      me: it.fields.Title === me,
    })).filter((p) => p.id);
  },

  userPhoto(userId) {
    let p = photoCache.get(userId);
    if (!p) {
      p = (async () => {
        const res = await fetch(`${GRAPH}/users/${encodeURIComponent(userId)}/photos/96x96/$value`, {
          headers: { Authorization: `Bearer ${await getGraphToken()}` },
        });
        return res.ok ? URL.createObjectURL(await res.blob()) : undefined;
      })().catch(() => undefined);
      photoCache.set(userId, p);
    }
    return p;
  },

  async deleteCup(id) {
    await graph(`${await listPath(lists.cups.name)}/${id}`, { method: "DELETE" });
  },

  async listCupClubs() { return (await allItems(lists.cup.name)).map(toCupClub); },

  cupChoices() {
    return (cupChoiceCache ??= (async () => {
      const { value } = await graph<{ value: SpColumn[] }>(`/sites/${await site()}/lists/${encodeURIComponent(lists.cup.name)}/columns`);
      const ch = (name: string) => value.find((c) => c.name === name)?.choice?.choices ?? [];
      return { teamCount: ch(C.teamCount), level: ch(C.levels[0]) };
    })().catch((e) => { cupChoiceCache = null; throw e; }));
  },

  async saveCupClub(id, changes) {
    const fields = fromCupClub(changes);
    const newId = await upsert(lists.cup.name, id, fields);
    // E-post är en länkkolumn – skrivs för sig, så att ett fel där inte stoppar resten.
    if (changes.email !== undefined) {
      const base = await listPath(lists.cup.name);
      const url = changes.email ? `mailto:${changes.email.trim()}` : null;
      try {
        await graph(`${base}/${newId}/fields`, { method: "PATCH", body: JSON.stringify({ [C.email]: url && { Url: url, Description: url } }) });
      } catch {
        await graph(`${base}/${newId}/fields`, { method: "PATCH", body: JSON.stringify({ [C.email]: url }) }).catch(() => {
          throw new Error("Allt utom e-postadressen sparades – ändra den direkt i listan THH Cup i SharePoint.");
        });
      }
    }
    return newId;
  },

  async deleteCupClub(id) { await graph(`${await listPath(lists.cup.name)}/${id}`, { method: "DELETE" }); },

  listOpponents: async (): Promise<Opponent[]> => {
    const [items, url] = await Promise.all([allItems(lists.opponents.name), listUrl(lists.opponents.name).catch(() => undefined)]);
    return items
      .map(({ id, fields: f }) => ({ name: str(f[O.name]) ?? "", logoUrl: photo(f[O.logo], url && `${url}/Attachments/${id}`) }))
      .filter((o) => o.name)
      .sort((a, b) => a.name.localeCompare(b.name, "sv"));
  },

  async listCallups(matchId) {
    const [rows, teamCol] = await Promise.all([matchRows(matchId), findTeamColumn()]);
    return rows.map((r) => toCallup(r, teamCol));
  },

  async listAllCallups() {
    const [rows, teamCol] = await Promise.all([matchRows(), findTeamColumn()]);
    return rows.map((r) => toCallup(r, teamCol));
  },

  matchColumns: async () => {
    const [team, kind] = await Promise.all([findTeamColumn(), findKindColumn()]);
    return { team: !!team, kind: !!kind };
  },

  /** Lägger till, ändrar och tar bort rader så att listan speglar uttagningen. Räknarna följer med. */
  async saveCallups(match, wanted) {
    const matchId = match.id;
    const base = await listPath(lists.matchRows.name);
    const { title, day } = splitKey(matchId);
    const [rows, teamCol, kindCol] = await Promise.all([matchRows(matchId), findTeamColumn(), findKindColumn()]);
    const deltas = new Map<string, { callups: number; games: number }>();
    const bump = (id: string, callups: number, games: number) => {
      const d = deltas.get(id) ?? { callups: 0, games: 0 };
      deltas.set(id, { callups: d.callups + callups, games: d.games + games });
    };

    const existing = new Map<string, Item>();
    const toDelete: Item[] = [];
    for (const r of rows) {
      const pid = lookupId(r.fields);
      if (existing.has(pid)) toDelete.push(r); // dubblett av samma spelare i samma match
      else existing.set(pid, r);
    }
    const wantedIds = new Set(wanted.map((c) => c.playerId));
    for (const [pid, r] of existing) if (!wantedIds.has(pid)) toDelete.push(r);

    const ops: Promise<unknown>[] = toDelete.map((r) => {
      bump(lookupId(r.fields), -1, PLAYED.includes(str(r.fields[R.answered]) ?? "") ? -1 : 0);
      return graph(`${base}/${r.id}`, { method: "DELETE" });
    });

    for (const c of wanted) {
      const row = existing.get(c.playerId);
      const before = str(row?.fields[R.answered]);
      const answer = c.status === "Kan inte" ? "Nej" : PLAYED.includes(before ?? "") ? before! : "Ja";
      const fields: Record<string, unknown> = { [R.answered]: answer };
      if (teamCol) fields[teamCol] = c.team || null;
      const playedNow = PLAYED.includes(answer) ? 1 : 0;
      if (!row) {
        bump(c.playerId, 1, playedNow);
        ops.push(graph(base, { method: "POST", body: JSON.stringify({ fields: { ...fields, [R.title]: title, [R.date]: spDate(day), [`${R.player}LookupId`]: c.playerId, [R.called]: "Ja", ...(kindCol ? { [kindCol]: match.kind } : {}) } }) }));
      } else if (before !== answer || (teamCol && str(row.fields[teamCol]) !== (c.team || undefined))) {
        bump(c.playerId, 0, playedNow - (PLAYED.includes(before ?? "") ? 1 : 0));
        ops.push(graph(`${base}/${row.id}/fields`, { method: "PATCH", body: JSON.stringify(fields) }));
      }
    }
    await Promise.all(ops);
    await adjustCounters(deltas);
    return (await matchRows(matchId)).map((r) => toCallup(r, teamCol));
  },
};

// --- Bilder ----------------------------------------------------------------------------------
// Bilder i SharePoint (bildkolumner, BildLink) kräver SharePoint-inloggning, som webbläsaren inte skickar
// när appen ligger på en annan adress. De hämtas därför med den inloggades token:
//   1. Graph: /shares/{url}/driveItem ger en tillfällig nedladdningsadress (bilder i t.ex. Webbplatstillgångar).
//   2. SharePoint REST, om behörigheten SharePoint → AllSites.Read är godkänd (bilder sparade som bilagor).

const imageCache = new Map<string, Promise<string | undefined>>();
const shareId = (url: string) => "u!" + btoa(unescape(encodeURIComponent(url))).replace(/=+$/, "").replace(/\//g, "_").replace(/\+/g, "-");

async function loadImage(url: string): Promise<string | undefined> {
  const u = new URL(url);
  // Webbsidan ligger på https – en http-adress blockeras av webbläsaren, så prova https.
  if (u.protocol === "http:") u.protocol = "https:";
  if (!u.hostname.endsWith(".sharepoint.com")) return u.href;
  try {
    const item = await graph<{ "@microsoft.graph.downloadUrl"?: string }>(`/shares/${shareId(u.href)}/driveItem`);
    if (item["@microsoft.graph.downloadUrl"]) return item["@microsoft.graph.downloadUrl"];
  } catch { /* prova SharePoint REST */ }
  const token = await getTokenSilent([`https://${u.hostname}/AllSites.Read`]);
  const site = config.site?.split(":")[1];
  if (!token) console.warn("Team 16: saknar SharePoint-behörighet (AllSites.Read) – behövs för bilder som ligger som bilagor.");
  if (!token || !site) return undefined;
  const path = decodeURIComponent(u.pathname).replace(/'/g, "''");
  const res = await fetch(`https://${u.hostname}${site}/_api/web/GetFileByServerRelativePath(decodedurl='${encodeURIComponent(path)}')/$value`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.ok ? URL.createObjectURL(await res.blob()) : undefined;
}

/** Ger en adress som går att visa i <img>, eller undefined om bilden inte gick att hämta. */
export function resolveImage(url: string): Promise<string | undefined> {
  if (!imageCache.has(url)) {
    imageCache.set(url, loadImage(url).catch(() => undefined).then((img) => {
      if (!img) console.warn("Team 16: bilden kunde inte hämtas:", url);
      return img;
    }));
  }
  return imageCache.get(url)!;
}

/** Skickar kallelsen som mejl från den inloggade ledarens egen brevlåda. */
/**
 * Skickar mejl från lagets brevlåda (config.mailFrom) – kräver "Skicka som" på den och Mail.Send.Shared.
 * Utan mailFrom skickas det från den inloggade. Svar hamnar i lagets brevlåda.
 */
/**
 * Mejl som inte redan är byggda med mejlmallen (mailLayout) läggs in i den – med `kicker` som liten text i
 * sidhuvudet (t.ex. "Kallelse").
 */
/** `from`: brevlådan som mejlet skickas från, t.ex. config.cupMailFrom för cupens mejl. */
export async function sendMail(to: string[], subject: string, html: string, visible = false, kicker = "", images: InlineImage[] = [], from = config.mailFrom) {
  const recipients = to.map((address) => ({ emailAddress: { address } }));
  const content = html.includes("data-thh-mail") ? html : mailLayout({ kicker, blocks: [{ html }] });
  // Bilder från public/ som mejlet hänvisar till med cid:, plus de som skickas med (t.ex. en Swish-QR-kod).
  const files = (await Promise.all(Object.entries(MAIL_IMAGES)
    .filter(([cid]) => content.includes(`cid:${cid}`))
    .map(([cid, file]) => publicImage(cid, file)))).filter((x) => !!x);
  const attachments = [...files, ...images.map((i) => inline(i.cid, i.name, i.base64))];
  const message = {
    subject,
    body: { contentType: "HTML", content },
    ...(visible ? { toRecipients: recipients } : { bccRecipients: recipients }),
    ...(attachments.length ? { attachments } : {}),
  };
  const send = (saveToSentItems: boolean) => graph(from ? `/users/${encodeURIComponent(from)}/sendMail` : `/me/sendMail`, {
    method: "POST",
    body: JSON.stringify({ message, saveToSentItems }),
  });
  try {
    await send(true);
  } catch (e) {
    let m = (e as Error).message;
    if (!from) throw e;
    // Med bara "Skicka som" (utan fullständig åtkomst) kan Exchange inte spara i lagbrevlådans Skickat och svarar
    // ErrorItemNotFound. Skicka då utan att spara en kopia.
    if (/ErrorItemNotFound/i.test(m)) {
      try { await send(false); return; } catch (e2) { m = (e2 as Error).message; }
    }
    const detail = ` (${m.slice(0, 160)})`;
    if (/ErrorSendAsDenied|SendAs|AccessDenied|ErrorAccessDenied|Graph 403/i.test(m)) {
      throw new Error(`Du får inte skicka som ${from}. En administratör behöver ge dig (eller ledargruppen) "Skicka som" på lagets brevlåda i Exchange admin center. Det kan ta upp till en timme innan det gäller.${detail}`);
    }
    if (/MailboxNotEnabledForRESTAPI|ResourceNotFound|ErrorInvalidUser|ErrorNonExistentMailbox/i.test(m)) {
      throw new Error(`${from} hittades inte som brevlåda. Kontrollera att adressen är en användare eller delad brevlåda (inte en grupp).${detail}`);
    }
    if (/ErrorItemNotFound|Graph 404/i.test(m)) {
      throw new Error(`Mejlet kunde inte skickas från ${from}. ${await diagnoseSender(from)}${detail}`);
    }
    throw new Error(m);
  }
}

/** En inbäddad bild (cid) i mejlet. */
export interface InlineImage { cid: string; name: string; base64: string }

/** Bilder i public/ som mejlen kan hänvisa till (cid → fil). Visas direkt utan "visa bilder". */
const MAIL_IMAGES: Record<string, string> = {
  [LOGO_CID]: "mail-logo.png",
  [CUP_ICON_CID]: "mail-cup-icon.png",
  [CUP_LOGO_CID]: "mail-cup-logo.png",
};
const inline = (cid: string, name: string, base64: string) => ({
  "@odata.type": "#microsoft.graph.fileAttachment", name, contentType: "image/png", contentBytes: base64, isInline: true, contentId: cid,
});
const mailImageCache = new Map<string, Promise<Record<string, unknown> | null>>();
const publicImage = (cid: string, file: string) => {
  if (!mailImageCache.has(cid)) mailImageCache.set(cid, (async () => {
    const res = await fetch(`${import.meta.env.BASE_URL}${file}`);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return inline(cid, cid === LOGO_CID ? "thh-team-16.png" : file, btoa(bin));
  })().catch(() => null));
  return mailImageCache.get(cid)!;
};

/** Förklarar varför Exchange inte hittar något när mejlet ska skickas från lagets brevlåda. */
async function diagnoseSender(from: string): Promise<string> {
  try {
    const me = await graph<{ userPrincipalName: string; mail?: string; userType?: string; assignedPlans?: { service: string; capabilityStatus: string }[] }>(
      "/me?$select=userPrincipalName,mail,userType,assignedPlans");
    const who = me.userPrincipalName;
    const exchange = (me.assignedPlans ?? []).some((p) => p.service.toLowerCase() === "exchange" && p.capabilityStatus === "Enabled");
    const self = [me.userPrincipalName, me.mail].some((x) => x?.toLowerCase() === from.toLowerCase());
    if (self && !exchange) return `Du är inloggad som ${who}, som är samma konto som lagets brevlåda – och kontot har ingen Exchange Online-licens, så det finns ingen brevlåda att skicka från. Ge kontot en licens med Exchange, eller gör lagets adress till en delad brevlåda.`;
    if (me.userType === "Guest") return `Du är inloggad som gäst (${who}). Gäster har ingen brevlåda i lagets tenant och kan inte skicka från lagets brevlåda.`;
    if (!exchange) return `Ditt konto ${who} har ingen Exchange Online-licens. För att skicka från lagets brevlåda behöver den inloggade själv ha en brevlåda.`;
    return `Ditt konto ${who} har en brevlåda, så det som saknas är troligen behörigheten "Skicka som" (och gärna "Fullständig åtkomst") på ${from} i Exchange admin center, eller att ${from} inte har någon brevlåda. Ändringar i Exchange kan ta upp till en timme.`;
  } catch {
    return `Du behöver "Skicka som" och gärna "Fullständig åtkomst" på lagets brevlåda (Exchange admin center). Ändringar i Exchange kan ta upp till en timme.`;
  }
}

// ---- Andra cuper (listan "Cuper") ----
type CupsKey = keyof typeof lists.cups.fields;
type CupsCol = { name: string; displayName: string; type: string };
let cupsColumnList: Promise<CupsCol[]> | null = null;
const loadCupsColumns = () => (cupsColumnList ??= (async () => {
  try {
    const { value } = await graph<{ value: SpColumn[] }>(
      `/sites/${await site()}/lists/${encodeURIComponent(lists.cups.name)}/columns`);
    return value.map((c) => ({
      name: c.name, displayName: c.displayName,
      type: c.boolean ? "boolean" : c.dateTime ? "date" : c.number ? "number" : c.choice ? "choice" : c.hyperlinkOrPicture ? "hyperlink" : "text",
    }));
  } catch (e) {
    cupsColumnList = null;
    if (/Graph 404/.test((e as Error).message)) throw new ListMissingError(lists.cups.name);
    throw e;
  }
})());
/** Internt namn per fält, hittat på internt namn eller visningsnamn (utan hänsyn till versaler och mellanslag). */
const cupsColumns = async () => {
  const cols = await loadCupsColumns();
  const simple = (s: string) => s.toLowerCase().replace(/[\s_]|x0020/g, "");
  const out: Partial<Record<CupsKey, string>> = {};
  for (const [k, wanted] of Object.entries(lists.cups.fields) as [CupsKey, string][]) {
    const w = simple(wanted);
    out[k] = cols.find((c) => simple(c.name) === w || simple(c.displayName) === w)?.name;
  }
  return out;
};
const cupsColumnTypes = async () => new Map((await loadCupsColumns()).map((c) => [c.name, c.type]));

// ---- Närvaro (listan "Närvaro") ----
let myPresenceItem: string | undefined;
const photoCache = new Map<string, Promise<string | undefined>>();
let presenceCols: Promise<{ name?: string; email?: string }> | null = null;
const presenceColumns = () => (presenceCols ??= (async () => {
  try {
    const { value } = await graph<{ value: SpColumn[] }>(`/sites/${await site()}/lists/${encodeURIComponent(lists.presence.name)}/columns`);
    const find = (w: string) => value.find((c) => c.name.toLowerCase() === w.toLowerCase() || c.displayName.toLowerCase() === w.toLowerCase())?.name;
    return { name: find(lists.presence.fields.name), email: find(lists.presence.fields.email) };
  } catch (e) {
    presenceCols = null;
    if (/Graph 404/.test((e as Error).message)) throw new ListMissingError(lists.presence.name);
    throw e;
  }
})());
const presenceItems = async () =>
  (await graph<{ value: (Item & { lastModifiedDateTime: string })[] }>(
    `/sites/${await site()}/lists/${encodeURIComponent(lists.presence.name)}/items?expand=fields&$top=200`)).value;

// ---- Admin: skapa listor och kolumner som saknas ----
/** Att skapa listor och kolumner kräver mer än Sites.ReadWrite.All. Begärs bara här, inte vid vanlig inloggning. */
const MANAGE = ["Sites.Manage.All"];
type ListInfo = { id: string; webUrl: string };
const listInfo = async (name: string) => {
  try {
    return await graph<ListInfo>(`/sites/${await site()}/lists/${encodeURIComponent(name)}?$select=id,webUrl`);
  } catch (e) {
    if (/Graph 404/.test((e as Error).message)) return null;
    throw e;
  }
};
const listColumnNames = async (name: string) =>
  (await graph<{ value: { name: string; displayName: string }[] }>(
    `/sites/${await site()}/lists/${encodeURIComponent(name)}/columns?$select=name,displayName`)).value;
const settingsUrl = (l: ListInfo) => `${l.webUrl.replace(/\/Lists\/[^/]+\/?$/, "")}/_layouts/15/listedit.aspx?List=${encodeURIComponent(`{${l.id}}`)}`;

async function setupStatus(): Promise<ListStatus[]> {
  return Promise.all(LIST_SPECS.map(async (spec) => {
    const l = await listInfo(spec.name);
    if (!l) return { name: spec.name, exists: false, missing: spec.columns.map((c) => c.display) };
    const cols = await listColumnNames(spec.name);
    return { name: spec.name, exists: true, missing: spec.columns.filter((c) => !hasColumn(cols, c)).map((c) => c.display), settingsUrl: settingsUrl(l) };
  }));
}

/** Skapar listan om den saknas (och får skapas), annars de kolumner som saknas. */
async function setupList(name: string): Promise<void> {
  const spec = LIST_SPECS.find((s) => s.name === name);
  if (!spec) throw new Error(`Okänd lista: ${name}`);
  const explain = (e: unknown) => {
    const m = (e as Error).message;
    if (/Graph 403|accessDenied/i.test(m)) return new Error(`Du saknar behörighet att ändra listor på webbplatsen. Du behöver vara ägare av SharePoint-webbplatsen, och appen behöver behörigheten Sites.Manage.All (Entra → Appregistreringar → API-behörigheter). (${m.slice(0, 160)})`);
    return e as Error;
  };
  try {
    const exists = await listInfo(spec.name);
    if (!exists) {
      if (!spec.create) throw new Error(`Listan "${spec.name}" finns inte. Den kommer från Power Appen och skapas inte här.`);
      await graph(`/sites/${await site()}/lists`, {
        method: "POST",
        body: JSON.stringify({ displayName: spec.name, list: { template: "genericList" }, columns: spec.columns.map(columnDefinition) }),
      }, MANAGE);
    } else {
      const cols = await listColumnNames(spec.name);
      for (const c of spec.columns.filter((c) => !hasColumn(cols, c))) {
        await graph(`/sites/${await site()}/lists/${encodeURIComponent(spec.name)}/columns`, { method: "POST", body: JSON.stringify(columnDefinition(c)) }, MANAGE);
      }
    }
  } catch (e) {
    throw explain(e);
  }
  // Läs om kolumnerna nästa gång de behövs.
  cupsColumnList = null;
  presenceCols = null;
  matchColumnNames = null;
}
