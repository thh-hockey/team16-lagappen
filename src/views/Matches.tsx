import { useEffect, useState } from "react";
import { SpImage } from "../components/SpImage";
import { useMockData } from "../config";
import { data } from "../data";
import type { Match, MatchKind, Opponent, Player } from "../types";
import { isEvent } from "../types";
import { usePerms } from "../roles";
import { TeamBuilder } from "./TeamBuilder";
import { Trios } from "./Trios";

const KINDS: MatchKind[] = ["Poolspel", "Seriematch", "Träningsmatch", "Cup"];
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { weekday: "short", day: "numeric", month: "short" });

export function Matches({ matches, players, opponents, onSave, openId }: { matches: Match[]; players: Player[]; opponents: Opponent[]; onSave: (m: Match) => Promise<Match>; openId?: string }) {
  // openId: startsidan kan öppna lagbygget för en match direkt.
  const perms = usePerms();
  const [selected, setSelected] = useState<Match | null>(() => matches.find((m) => m.id === openId) ?? null);
  const [editing, setEditing] = useState<Match | null>(null);
  const [today] = useState(() => new Date().toLocaleDateString("sv-SE"));
  const [canSaveKind, setCanSaveKind] = useState(true);
  const [view, setView] = useState<"lista" | "treor">("lista");

  useEffect(() => { data.matchColumns().then((c) => setCanSaveKind(c.kind)); }, []);

  if (selected) return <TeamBuilder match={selected} players={players} onBack={() => setSelected(null)} />;

  const logo = (m: Match) => opponents.find((o) => o.name === (m.opponent ?? m.title))?.logoUrl;

  // Kommande matcher först (närmast överst), sedan tidigare matcher (senaste överst).
  const isPast = (m: Match) => new Date(m.date).toLocaleDateString("sv-SE") < today;
  const upcoming = [...matches].sort((a, b) =>
    Number(isPast(a)) - Number(isPast(b)) || (isPast(a) ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
  return (
    <section>
      <div className="toolbar">
        <h2>{view === "treor" ? "3 mot 3" : "Matcher & kallelser"}</h2>
        {perms.levels && (
          <div className="chips">
            <button className={`chip${view === "lista" ? " on" : ""}`} onClick={() => setView("lista")}>Matcher</button>
            <button className={`chip${view === "treor" ? " on" : ""}`} onClick={() => setView("treor")}>3 mot 3</button>
          </div>
        )}
        <span className="spacer" />
        {view === "lista" && perms.edit && <button className="btn primary" onClick={() => setEditing({ id: "new", title: "", kind: "Poolspel", date: new Date().toISOString() })}>+ Ny match</button>}
      </div>
      {perms.levels && view === "treor" ? <Trios players={players} matches={matches} /> : <div className="match-list">
        {upcoming.map((m) => (
          <article key={m.id} className={`match kind-${m.kind}`}>
            <div className="match-date">
              <b>{new Date(m.date).getDate()}</b>
              <span>{new Date(m.date).toLocaleDateString("sv-SE", { month: "short" })}</span>
            </div>
            <SpImage className="match-logo" src={logo(m)} fallback={logo(m) && <span className="match-logo match-logo-alt" title="Loggan gick inte att visa – kontrollera Logo i listan Motståndare">{(m.opponent ?? m.title).trim().charAt(0)}</span>} />
            <div className="match-info">
              <span className="pill">{m.kind}</span>
              <h3>{m.title}</h3>
              <p className="muted">{fmtDate(m.date)}{m.meetTime && ` · samling ${m.meetTime}`}{m.venue && ` · ${m.venue}`}</p>
            </div>
            <div className="match-actions">
              {perms.edit && <button className="btn" onClick={() => setEditing(m)}>Ändra</button>}
              <button className="btn primary" onClick={() => setSelected(m)}>{perms.edit ? "Ta ut lag →" : "Visa laget →"}</button>
            </div>
          </article>
        ))}
      </div>}
      {editing && (
        <div className="modal" onClick={() => setEditing(null)}>
          <form
            className="modal-body form"
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => { e.preventDefault(); await onSave(editing); setEditing(null); }}
          >
            <h3>{editing.id === "new" ? "Ny match" : "Ändra match"}</h3>
            <label>Typ
              <select value={editing.kind} onChange={(e) => setEditing({ ...editing, kind: e.target.value as MatchKind })}>
                {KINDS.map((k) => <option key={k}>{k}</option>)}
              </select>
            </label>
            {/* Namnet sparas som Title i listan Matcher: motståndaren i seriematch, annars platsen/arrangören. */}
            <label>{isEvent(editing.kind) ? "Plats / arrangör" : "Motståndare"}
              <input
                required
                list="opponents"
                placeholder={isEvent(editing.kind) ? "t.ex. Haninge eller Hammarby IF" : "t.ex. Djurgården"}
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value, opponent: e.target.value })}
              />
              <datalist id="opponents">{opponents.map((o) => <option key={o.name} value={o.name} />)}</datalist>
            </label>
            <div className="row">
              <label>Datum<input type="date" value={editing.date.slice(0, 10)} onChange={(e) => setEditing({ ...editing, date: new Date(e.target.value + "T09:00").toISOString() })} /></label>
              <label>Samling<input type="time" value={editing.meetTime ?? ""} onChange={(e) => setEditing({ ...editing, meetTime: e.target.value })} /></label>
            </div>
            <label>Plats<input value={editing.venue ?? ""} onChange={(e) => setEditing({ ...editing, venue: e.target.value })} /></label>
            <label>Info till föräldrar<textarea rows={3} value={editing.notes ?? ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} /></label>
            {!useMockData && (
              <p className="muted">
                Samling, plats och info sparas inte i SharePoint – de följer bara med i kallelsen.
                {!canSaveKind && <> <b>Typen sparas inte heller</b> – skapa en textkolumn som heter <b>Typ</b> i listan Matcher.</>}
              </p>
            )}
            <div className="row end">
              <button type="button" className="btn" onClick={() => setEditing(null)}>Avbryt</button>
              <button className="btn primary">Spara</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
