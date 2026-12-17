import { Fragment, useEffect, useMemo, useState } from "react";
import { data } from "../data";
import type { Callup, Match, MatchKind, Player } from "../types";

/**
 * Statistik från listan Matcher: varje rad är en kallelse. Den som tackat nej räknas som kallad men inte som spelad.
 * Underlaget för samtal med föräldrar om speltid – klicka på en spelare för att se varje kallelse.
 */

type SortKey = "name" | "called" | "played" | "declined" | "share" | "last";
const KINDS: MatchKind[] = ["Poolspel", "Seriematch", "Träningsmatch", "Cup"];

/** Säsongen börjar 1 augusti. */
const seasonOf = (iso: string) => {
  const d = new Date(iso);
  const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}/${String(y + 1).slice(2)}`;
};
const fmt = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { day: "numeric", month: "short", year: "numeric" });
const played = (c: Callup) => c.status !== "Kan inte";

export function Stats({ players, matches }: { players: Player[]; matches: Match[] }) {
  const [callups, setCallups] = useState<Callup[] | null>(null);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<MatchKind | "">("");
  const [season, setSeason] = useState("");
  const [onlyPast, setOnlyPast] = useState(true);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "called", desc: true });
  const [open, setOpen] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    data.listAllCallups().then(setCallups, (e: Error) => setError(e.message));
  }, []);

  const byId = useMemo(() => new Map(matches.map((m) => [m.id, m])), [matches]);
  const seasons = useMemo(() => [...new Set(matches.map((m) => seasonOf(m.date)))].sort().reverse(), [matches]);

  const rows = useMemo(() => {
    const keep = (c: Callup) => {
      const m = byId.get(c.matchId);
      if (!m) return false;
      if (kind && m.kind !== kind) return false;
      if (season && seasonOf(m.date) !== season) return false;
      if (onlyPast && new Date(m.date).getTime() > now) return false;
      return true;
    };
    const cs = (callups ?? []).filter(keep);
    return players
      .filter((p) => p.active)
      .map((p) => {
        const mine = cs
          .filter((c) => c.playerId === p.id)
          .map((c) => ({ c, m: byId.get(c.matchId)! }))
          .sort((a, b) => b.m.date.localeCompare(a.m.date));
        const pl = mine.filter((x) => played(x.c));
        return {
          p,
          mine,
          called: mine.length,
          played: pl.length,
          declined: mine.length - pl.length,
          share: mine.length ? pl.length / mine.length : -1,
          last: pl[0]?.m.date ?? "",
        };
      });
  }, [callups, players, byId, kind, season, onlyPast, now]);

  const sorted = useMemo(() => {
    const val = (r: (typeof rows)[number]) => (sort.key === "name" ? `${r.p.firstName} ${r.p.lastName}` : r[sort.key]);
    return [...rows].sort((a, b) => {
      const x = val(a), y = val(b);
      const d = typeof x === "string" ? x.localeCompare(y as string, "sv") : (x as number) - (y as number);
      return sort.desc ? -d : d;
    });
  }, [rows, sort]);

  const avg = (k: "called" | "played") => (rows.length ? rows.reduce((s, r) => s + r[k], 0) / rows.length : 0);
  const head = (key: SortKey, label: string, title?: string) => (
    <th
      className={sort.key === key ? "on" : ""}
      title={title}
      onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== "name" }))}
    >
      {label}{sort.key === key ? (sort.desc ? " ▾" : " ▴") : ""}
    </th>
  );

  return (
    <section>
      <div className="toolbar">
        <h2>Statistik <small>kallelser per spelare</small></h2>
      </div>
      <div className="toolbar">
        <div className="chips">
          <button className={`chip${kind === "" ? " on" : ""}`} onClick={() => setKind("")}>Alla</button>
          {KINDS.map((k) => <button key={k} className={`chip${kind === k ? " on" : ""}`} onClick={() => setKind(k)}>{k}</button>)}
        </div>
        <select value={season} onChange={(e) => setSeason(e.target.value)} aria-label="Säsong">
          <option value="">Alla säsonger</option>
          {seasons.map((s) => <option key={s} value={s}>Säsong {s}</option>)}
        </select>
        <label className="check"><input type="checkbox" checked={onlyPast} onChange={(e) => setOnlyPast(e.target.checked)} /> Bara passerade matcher</label>
      </div>
      <p className="muted hint">
        Varje kallelse räknas, även när spelaren tackat nej. Snitt i laget: {avg("called").toFixed(1)} kallelser och {avg("played").toFixed(1)} spelade.
        Klicka på en spelare för att se alla kallelser.
      </p>
      {error && <div className="error">{error}</div>}
      {!callups && !error && <p className="muted">Hämtar…</p>}
      {callups && (
        <div className="table-wrap">
          <table className="stats">
            <thead>
              <tr>
                {head("name", "Spelare")}
                {head("called", "Kallad")}
                {head("played", "Spelat")}
                {head("declined", "Tackat nej")}
                {head("share", "Andel spelat")}
                {head("last", "Senast spelat")}
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <Fragment key={r.p.id}>
                  <tr className={`prow${open === r.p.id ? " open" : ""}`} onClick={() => setOpen(open === r.p.id ? null : r.p.id)}>
                    <td><span className="num">#{r.p.number ?? "–"}</span> {r.p.firstName} {r.p.lastName}{r.p.position === "MV" && <span className="muted"> (MV)</span>}</td>
                    <td>{r.called}</td>
                    <td>{r.played}</td>
                    <td className={r.declined ? "declined" : ""}>{r.declined}</td>
                    <td>{r.share < 0 ? "–" : `${Math.round(r.share * 100)} %`}</td>
                    <td>{r.last ? fmt(r.last) : "–"}</td>
                  </tr>
                  {open === r.p.id && (
                    <tr className="detail">
                      <td colSpan={6}>
                        {r.mine.length ? (
                          <ul>
                            {r.mine.map(({ c, m }) => (
                              <li key={c.id}>
                                <span className="date">{fmt(m.date)}</span>
                                <span>{m.kind === "Seriematch" || m.title.toLowerCase().startsWith(m.kind.toLowerCase()) ? m.title : `${m.kind} – ${m.title}`}</span>
                                <span className={`answer${played(c) ? "" : " no"}`}>{played(c) ? (c.status === "Reserv" ? "Reserv" : c.team || "Spelade") : "Tackat nej"}</span>
                              </li>
                            ))}
                          </ul>
                        ) : <span className="muted">Inga kallelser med det här urvalet.</span>}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
