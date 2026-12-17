import { getGraphToken } from "../auth";
import { config, lists } from "../config";
import type { Callup, Match, Player } from "../types";
import type { DataSource } from "./source";

// SharePoint-listorna via Microsoft Graph:
//   GET  /sites/{site}/lists/{list}/items?expand=fields
//   POST /sites/{site}/lists/{list}/items            { fields }
//   PATCH /sites/{site}/lists/{list}/items/{id}/fields { ... }
//   DELETE /sites/{site}/lists/{list}/items/{id}

const GRAPH = "https://graph.microsoft.com/v1.0";
let siteId: string | null = null;

async function graph<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getGraphToken();
  const res = await fetch(GRAPH + path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "HonorNonIndexedQueriesWarningMayFailRandomly", ...init.headers },
  });
  if (!res.ok) throw new Error(`Graph ${res.status}: ${await res.text()}`);
  return res.status === 204 ? (undefined as T) : res.json();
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

const P = lists.players.fields, M = lists.matches.fields, C = lists.callups.fields;
const str = (v: unknown) => (v == null ? undefined : String(v));
const num = (v: unknown) => (v == null || v === "" ? undefined : Number(v));
const photo = (v: unknown) => (typeof v === "string" ? (v.startsWith("{") ? JSON.parse(v).serverUrl + JSON.parse(v).serverRelativeUrl : v) : (v as { Url?: string })?.Url);

const toPlayer = ({ id, fields: f }: Item): Player => ({
  id,
  firstName: str(f[P.firstName]) ?? "",
  lastName: str(f[P.lastName]) ?? "",
  number: num(f[P.number]),
  position: (str(f[P.position]) ?? "F") as Player["position"],
  level: num(f[P.level]),
  shoots: str(f[P.shoots]) as Player["shoots"],
  birthYear: num(f[P.birthYear]),
  photoUrl: photo(f[P.photoUrl]),
  guardianEmails: (str(f[P.guardianEmails]) ?? "").split(/[;,\s]+/).filter(Boolean),
  active: f[P.active] !== false,
  tagline: str(f[P.tagline]),
});

const fromPlayer = (p: Player) => ({
  [P.firstName]: p.firstName, [P.lastName]: p.lastName, [P.number]: p.number, [P.position]: p.position,
  [P.level]: p.level, [P.shoots]: p.shoots, [P.birthYear]: p.birthYear, [P.guardianEmails]: p.guardianEmails.join("; "),
  [P.active]: p.active, [P.tagline]: p.tagline,
});

const toMatch = ({ id, fields: f }: Item): Match => ({
  id, title: str(f[M.title]) ?? "", kind: (str(f[M.kind]) ?? "Seriematch") as Match["kind"], opponent: str(f[M.opponent]),
  date: str(f[M.date]) ?? new Date().toISOString(), meetTime: str(f[M.meetTime]), venue: str(f[M.venue]), notes: str(f[M.notes]),
});

const fromMatch = (m: Match) => ({
  [M.title]: m.title, [M.kind]: m.kind, [M.opponent]: m.opponent, [M.date]: m.date, [M.meetTime]: m.meetTime, [M.venue]: m.venue, [M.notes]: m.notes,
});

const toCallup = ({ id, fields: f }: Item): Callup => ({
  id, matchId: str(f[C.matchId]) ?? "", playerId: str(f[C.playerId]) ?? "", team: str(f[C.team]) ?? "Lag 1", status: (str(f[C.status]) ?? "Kallad") as Callup["status"],
});

export const graphSource: DataSource = {
  kind: "sharepoint",
  listPlayers: async () => (await allItems(lists.players.name)).map(toPlayer),
  async savePlayer(p) { return { ...p, id: await upsert(lists.players.name, p.id, fromPlayer(p)) }; },
  listMatches: async () => (await allItems(lists.matches.name)).map(toMatch),
  async saveMatch(m) { return { ...m, id: await upsert(lists.matches.name, m.id, fromMatch(m)) }; },
  listCallups: async (matchId) => (await allItems(lists.callups.name, `fields/${C.matchId} eq '${matchId}'`)).map(toCallup),
  async saveCallups(matchId, list) {
    const s = await site(), name = encodeURIComponent(lists.callups.name);
    const existing = await allItems(lists.callups.name, `fields/${C.matchId} eq '${matchId}'`);
    await Promise.all(existing.map((i) => graph(`/sites/${s}/lists/${name}/items/${i.id}`, { method: "DELETE" })));
    const ids = await Promise.all(list.map((c) => upsert(lists.callups.name, undefined, { [C.matchId]: matchId, [C.playerId]: c.playerId, [C.team]: c.team, [C.status]: c.status })));
    return list.map((c, i) => ({ ...c, id: ids[i] }));
  },
};

/** Skickar kallelsen som mejl från den inloggade ledarens egen brevlåda. */
export async function sendMail(to: string[], subject: string, html: string) {
  await graph(`/me/sendMail`, {
    method: "POST",
    body: JSON.stringify({ message: { subject, body: { contentType: "HTML", content: html }, bccRecipients: to.map((address) => ({ emailAddress: { address } })) } }),
  });
}
