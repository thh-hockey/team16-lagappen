import { useState } from "react";
import type { Match, MatchKind, Player } from "../types";
import { TeamBuilder } from "./TeamBuilder";

const KINDS: MatchKind[] = ["Poolspel", "Seriematch", "Träningsmatch", "Cup"];
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { weekday: "short", day: "numeric", month: "short" });

export function Matches({ matches, players, onSave }: { matches: Match[]; players: Player[]; onSave: (m: Match) => Promise<Match> }) {
  const [selected, setSelected] = useState<Match | null>(null);
  const [editing, setEditing] = useState<Match | null>(null);

  if (selected) return <TeamBuilder match={selected} players={players} onBack={() => setSelected(null)} />;

  const upcoming = [...matches].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <section>
      <div className="toolbar">
        <h2>Matcher & kallelser</h2>
        <button className="btn primary" onClick={() => setEditing({ id: "new", title: "", kind: "Poolspel", date: new Date().toISOString() })}>+ Ny match</button>
      </div>
      <div className="match-list">
        {upcoming.map((m) => (
          <article key={m.id} className={`match kind-${m.kind}`}>
            <div className="match-date">
              <b>{new Date(m.date).getDate()}</b>
              <span>{new Date(m.date).toLocaleDateString("sv-SE", { month: "short" })}</span>
            </div>
            <div className="match-info">
              <span className="pill">{m.kind}</span>
              <h3>{m.title}</h3>
              <p className="muted">{fmtDate(m.date)}{m.meetTime && ` · samling ${m.meetTime}`}{m.venue && ` · ${m.venue}`}</p>
            </div>
            <div className="match-actions">
              <button className="btn" onClick={() => setEditing(m)}>Ändra</button>
              <button className="btn primary" onClick={() => setSelected(m)}>Ta ut lag →</button>
            </div>
          </article>
        ))}
      </div>
      {editing && (
        <div className="modal" onClick={() => setEditing(null)}>
          <form
            className="modal-body form"
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => { e.preventDefault(); await onSave(editing); setEditing(null); }}
          >
            <h3>{editing.id === "new" ? "Ny match" : "Ändra match"}</h3>
            <label>Rubrik<input required value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} /></label>
            <label>Typ
              <select value={editing.kind} onChange={(e) => setEditing({ ...editing, kind: e.target.value as MatchKind })}>
                {KINDS.map((k) => <option key={k}>{k}</option>)}
              </select>
            </label>
            <label>Motståndare<input value={editing.opponent ?? ""} onChange={(e) => setEditing({ ...editing, opponent: e.target.value })} /></label>
            <div className="row">
              <label>Datum<input type="date" value={editing.date.slice(0, 10)} onChange={(e) => setEditing({ ...editing, date: new Date(e.target.value + "T09:00").toISOString() })} /></label>
              <label>Samling<input type="time" value={editing.meetTime ?? ""} onChange={(e) => setEditing({ ...editing, meetTime: e.target.value })} /></label>
            </div>
            <label>Plats<input value={editing.venue ?? ""} onChange={(e) => setEditing({ ...editing, venue: e.target.value })} /></label>
            <label>Info till föräldrar<textarea rows={3} value={editing.notes ?? ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} /></label>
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
