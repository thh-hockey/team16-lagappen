import { useEffect, useMemo, useState } from "react";
import { data } from "../data";
import { round1 } from "../format";
import type { Callup, Levels, Match, Player } from "../types";

type SortKey = "level" | keyof Levels;
const SORTS: [SortKey, string][] = [
  ["level", "Nivå"], ["skating", "Skridskor"], ["technique", "Teknik"], ["shooting", "Skott"], ["gameSense", "Spelförståelse"],
];
const AREAS: [keyof Levels, string][] = [["skating", "Skr"], ["technique", "Tek"], ["shooting", "Sko"], ["gameSense", "Spf"]];
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { day: "numeric", month: "short" });

const value = (p: Player, k: SortKey) => (k === "level" ? p.level : p.levels?.[k]);
const avg = (xs: (number | undefined)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined;
};

/**
 * 3 mot 3: utespelarna rangordnade efter nivå och delade i treor – de tre bästa ihop, sedan nästa tre osv.
 * Bara för isledare (visar rangordningen).
 */
export function Trios({ players, matches }: { players: Player[]; matches: Match[] }) {
  const [sort, setSort] = useState<SortKey>("level");
  const [source, setSource] = useState(""); // "" = alla aktiva, annars match-id
  const [callups, setCallups] = useState<Callup[] | null>(null);
  const [withGoalies, setWithGoalies] = useState(false);
  const [today] = useState(() => new Date().toLocaleDateString("sv-SE"));

  useEffect(() => {
    if (!source) return;
    let alive = true;
    data.listCallups(source).then((c) => alive && setCallups(c), () => alive && setCallups([]));
    return () => { alive = false; };
  }, [source]);

  // Matcher att välja bland: kommande först, sedan de senaste.
  const pickable = useMemo(() => {
    const day = (m: Match) => new Date(m.date).toLocaleDateString("sv-SE");
    const up = matches.filter((m) => day(m) >= today).sort((a, b) => a.date.localeCompare(b.date));
    const past = matches.filter((m) => day(m) < today).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
    return [...up, ...past];
  }, [matches, today]);

  const pool = useMemo(() => {
    let ps = players.filter((p) => p.active);
    if (source && callups) {
      const ids = new Set(callups.filter((c) => c.status !== "Kan inte").map((c) => c.playerId));
      ps = ps.filter((p) => ids.has(p.id));
    }
    return ps;
  }, [players, source, callups]);

  const goalies = pool.filter((p) => p.position === "MV");
  const skaters = withGoalies ? pool : pool.filter((p) => p.position !== "MV");
  const ranked = skaters.filter((p) => value(p, sort) != null)
    .sort((a, b) => value(b, sort)! - value(a, sort)! || (b.level ?? 0) - (a.level ?? 0) || a.firstName.localeCompare(b.firstName, "sv"));
  const noLevel = skaters.filter((p) => value(p, sort) == null);
  const trios: Player[][] = [];
  for (let i = 0; i < ranked.length; i += 3) trios.push(ranked.slice(i, i + 3));
  const loading = !!source && !callups;

  return (
    <>
      <div className="toolbar trio-tools">
        <label className="inline">Spelare
          <select value={source} onChange={(e) => { setCallups(null); setSource(e.target.value); }}>
            <option value="">Alla aktiva</option>
            {pickable.map((m) => <option key={m.id} value={m.id}>Uttagna: {m.title} {fmtDate(m.date)}</option>)}
          </select>
        </label>
        <div className="chips">
          {SORTS.map(([k, l]) => <button key={k} className={`chip${sort === k ? " on" : ""}`} onClick={() => setSort(k)}>{l}</button>)}
        </div>
        <label className="check"><input type="checkbox" checked={withGoalies} onChange={(e) => setWithGoalies(e.target.checked)} /> Med målvakter</label>
      </div>
      <p className="hint">
        De tre bästa ihop, sedan nästa tre och så vidare – sorterat på <b>{SORTS.find(([k]) => k === sort)![1].toLowerCase()}</b>.
        Bara isledare ser den här vyn.
      </p>
      {loading && <p className="hint">Hämtar uttagningen…</p>}
      {!loading && source && !pool.length && <p className="hint">Ingen är uttagen till den matchen än.</p>}
      <div className="trios">
        {trios.map((t, i) => {
          const a = avg(t.map((p) => value(p, sort)));
          return (
            <article key={i} className={`trio${i === 0 ? " best" : ""}`}>
              <header>
                <span className="trio-nr">{i + 1}</span>
                <h3>{i === 0 ? "Bästa tre" : `Trea ${i + 1}`}</h3>
                <span className="trio-avg"><small>Snitt</small><b>{round1(a)}</b></span>
              </header>
              <meter min={0} max={5} value={a ?? 0} />
              <ol>
                {t.map((p) => (
                  <li key={p.id}>
                    <span className="trio-num">{p.number ?? "–"}</span>
                    <span className="trio-name"><b>{p.firstName}</b> {p.lastName}<small>{p.position}</small></span>
                    <span className="trio-areas">
                      {AREAS.map(([k, l]) => (
                        <span key={k} className={sort === k ? "on" : undefined} title={SORTS.find(([s]) => s === k)![1]}>
                          <small>{l}</small>{p.levels?.[k] ?? "–"}
                        </span>
                      ))}
                    </span>
                    <b className={`trio-val${sort === "level" ? " on" : ""}`}>{round1(sort === "level" ? p.level : p.levels?.[sort])}</b>
                  </li>
                ))}
              </ol>
            </article>
          );
        })}
      </div>
      {!withGoalies && goalies.length > 0 && (
        <p className="hint">Målvakter (inte med i treorna): {goalies.map((p) => `${p.firstName} ${round1(p.level)}`).join(" · ")}</p>
      )}
      {noLevel.length > 0 && (
        <p className="hint">Saknar nivå{sort !== "level" && " i det här området"}: {noLevel.map((p) => p.firstName).join(", ")}</p>
      )}
    </>
  );
}
