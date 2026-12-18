import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { lists } from "../config";
import { data } from "../data";
import { ListMissingError } from "../data/source";
import { cupMatch, cupReminders, daysTo, going, inDays, today } from "../otherCups";
import { CUP_STATUSES, type CupStatus, type Match, type OtherCup } from "../types";

const fmt = (day?: string) => (day ? new Date(`${day}T12:00`).toLocaleDateString("sv-SE", { day: "numeric", month: "short" }) : "");
const fmtRange = (c: OtherCup) => (c.start ? (c.end && c.end !== c.start ? `${fmt(c.start)}–${fmt(c.end)}` : fmt(c.start)) : "Datum ej satt");
const STATUS_CLASS: Record<CupStatus, string> = { Intresse: "s-intresse", Anmäld: "s-anmald", Bekräftad: "s-bekraftad", Avböjd: "s-avbojd" };


type Filter = "kommande" | "tidigare" | "alla";

/** Andra föreningars cuper som laget åker på (listan "Cuper"). Bara ledare och isledare. */
export function OtherCups({ matches, onTakeOut }: { matches: Match[]; onTakeOut: (c: OtherCup) => Promise<void> }) {
  const [cups, setCups] = useState<OtherCup[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("kommande");
  const [editing, setEditing] = useState<OtherCup | null>(null);

  const load = () => data.listCups().then(
    (cs) => { setCups(cs); setMissing(false); },
    (e: Error) => (e instanceof ListMissingError ? setMissing(true) : setError(e.message)),
  );
  useEffect(() => { load(); }, []);

  const t = today();
  const shown = useMemo(() => {
    const list = (cups ?? []).filter((c) =>
      filter === "alla" ? true : filter === "tidigare" ? (c.end || c.start || "9") < t : (c.end || c.start || "9") >= t);
    return list.sort((a, b) => (a.start ?? "9").localeCompare(b.start ?? "9") * (filter === "tidigare" ? -1 : 1));
  }, [cups, filter, t]);

  const update = async (c: OtherCup, changes: Partial<OtherCup>) => {
    const next = { ...c, ...changes };
    setCups((cs) => cs!.map((x) => (x.id === c.id ? next : x)));
    try { await data.saveCup(next); } catch (e) { setError((e as Error).message); load(); }
  };
  const remove = async (c: OtherCup) => {
    if (!confirm(`Ta bort ${c.name}?`)) return;
    try { await data.deleteCup(c.id); await load(); } catch (e) { setError((e as Error).message); }
  };
  const takeOut = async (c: OtherCup) => {
    try { await onTakeOut(c); } catch (e) { setError((e as Error).message); }
  };

  if (missing) return <MissingList />;

  const upcoming = (cups ?? []).filter((c) => (c.end || c.start || "9") >= t && c.status !== "Avböjd");
  const reminders = cupReminders(cups ?? []);
  const unpaid = upcoming.filter((c) => going(c) && !c.paid).length;

  return (
    <>
      <div className="toolbar">
        <div className="chips">
          {([["kommande", "Kommande"], ["tidigare", "Tidigare"], ["alla", "Alla"]] as [Filter, string][]).map(([k, l]) => (
            <button key={k} className={`chip${filter === k ? " on" : ""}`} onClick={() => setFilter(k)}>{l}</button>
          ))}
        </div>
        <span className="spacer" />
        <button className="btn primary" onClick={() => setEditing({ id: "new", name: "", status: "Intresse", paid: false })}>+ Ny cup</button>
      </div>
      {error && <div className="error">{error}</div>}
      {!cups && !error && <p className="hint">Hämtar cuper…</p>}
      {cups && (
        <div className="cup-tiles">
          <div><b>{upcoming.filter(going).length}</b><span>Anmälda</span><small>kommande cuper</small></div>
          <div><b>{upcoming.filter((c) => c.status === "Intresse").length}</b><span>Intresse</span><small>inte anmälda än</small></div>
          <div className={reminders.some((r) => r.urgent) ? "warn" : ""}><b>{reminders.filter((r) => r.cup.status === "Intresse").length}</b><span>Sista anmälan</span><small>inom 30 dagar</small></div>
          <div className={unpaid ? "warn" : "ok"}><b>{unpaid}</b><span>Ej betalda</span><small>anmälda cuper</small></div>
        </div>
      )}
      <div className="ocups">
        {shown.map((c) => {
          const m = cupMatch(c, matches);
          const dl = c.deadline ? daysTo(c.deadline) : undefined;
          return (
            <article key={c.id} className={`ocup ${STATUS_CLASS[c.status]}`}>
              <div className="ocup-date">
                <b>{c.start ? new Date(`${c.start}T12:00`).getDate() : "?"}</b>
                <small>{c.start ? new Date(`${c.start}T12:00`).toLocaleDateString("sv-SE", { month: "short" }) : ""}</small>
              </div>
              <div className="ocup-main">
                <header>
                  <h3>{c.name}</h3>
                  <select className={`ocup-status ${STATUS_CLASS[c.status]}`} value={c.status} aria-label="Status"
                    onChange={(e) => update(c, { status: e.target.value as CupStatus })}>
                    {CUP_STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </header>
                <p className="ocup-meta">
                  {fmtRange(c)}{c.place && ` · ${c.place}`}{c.organizer && ` · ${c.organizer}`}
                </p>
                <dl>
                  {(c.teams || c.level) && <div><dt>Lag</dt><dd>{c.teams ? `${c.teams} lag` : ""}{c.teams && c.level ? " · " : ""}{c.level}</dd></div>}
                  {c.fee && <div><dt>Avgift</dt><dd>{c.fee}</dd></div>}
                  {c.deadline && (
                    <div><dt>Sista anmälan</dt>
                      <dd className={c.status === "Intresse" && dl! >= 0 && dl! <= 7 ? "urgent" : undefined}>
                        {fmt(c.deadline)}{c.status === "Intresse" && ` (${inDays(dl!)})`}
                      </dd>
                    </div>
                  )}
                  {c.notes && <div><dt>Anteckningar</dt><dd>{c.notes}</dd></div>}
                </dl>
                <footer>
                  {going(c) && (
                    <button className={`paid-btn${c.paid ? " on" : ""}`} onClick={() => update(c, { paid: !c.paid })} aria-pressed={c.paid}>
                      {c.paid ? "✓ Betalat" : "Ej betalat"}
                    </button>
                  )}
                  {c.link && <a className="btn ghost" href={c.link} target="_blank" rel="noreferrer">Inbjudan ↗</a>}
                  <span className="spacer" />
                  {going(c) && c.start && (
                    <button className="btn primary" onClick={() => takeOut(c)}>{m ? "Visa uttagning →" : "Ta ut lag →"}</button>
                  )}
                  <button className="btn ghost" onClick={() => setEditing(c)}>Ändra</button>
                  <button className="btn ghost" onClick={() => remove(c)}>Ta bort</button>
                </footer>
              </div>
            </article>
          );
        })}
      </div>
      {cups && !shown.length && (
        <p className="hint">{filter === "tidigare" ? "Inga tidigare cuper." : "Inga kommande cuper inlagda. Tryck på + Ny cup när ni får en inbjudan."}</p>
      )}
      {editing && <CupEditor cup={editing} onClose={() => setEditing(null)} onSaved={load} />}
    </>
  );
}

function CupEditor({ cup, onClose, onSaved }: { cup: OtherCup; onClose: () => void; onSaved: () => void }) {
  const [c, setC] = useState<OtherCup>(cup);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (p: Partial<OtherCup>) => setC((x) => ({ ...x, ...p }));
  const isNew = cup.id === "new";

  const save = async () => {
    if (c.end && c.start && c.end < c.start) { setError("Slutdatum är före startdatum."); return; }
    setSaving(true);
    setError("");
    try {
      await data.saveCup(c);
      onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  return createPortal(
    <div className="modal" onClick={onClose}>
      <form className="modal-body form wide" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="eyebrow">{isNew ? "Ny cup" : "Ändra cup"}</div>
        <div className="row">
          <label>Cupens namn<input required value={c.name} onChange={(e) => set({ name: e.target.value })} /></label>
          <label>Arrangör<input value={c.organizer ?? ""} onChange={(e) => set({ organizer: e.target.value })} /></label>
        </div>
        <div className="row">
          <label>Datum<input type="date" value={c.start ?? ""} onChange={(e) => set({ start: e.target.value || undefined })} /></label>
          <label>Slutdatum<input type="date" value={c.end ?? ""} min={c.start} onChange={(e) => set({ end: e.target.value || undefined })} /></label>
          <label>Sista anmälan<input type="date" value={c.deadline ?? ""} onChange={(e) => set({ deadline: e.target.value || undefined })} /></label>
        </div>
        <div className="row">
          <label>Plats<input value={c.place ?? ""} onChange={(e) => set({ place: e.target.value })} /></label>
          <label>Länk till inbjudan<input type="url" placeholder="https://" value={c.link ?? ""} onChange={(e) => set({ link: e.target.value })} /></label>
        </div>
        <div className="row">
          <label>Antal lag<input type="number" min={0} max={9} value={c.teams ?? ""} onChange={(e) => set({ teams: e.target.value ? Number(e.target.value) : undefined })} /></label>
          <label>Nivå<input placeholder="t.ex. 1 Svår, 1 Lätt/Mellan" value={c.level ?? ""} onChange={(e) => set({ level: e.target.value })} /></label>
          <label>Avgift<input placeholder="t.ex. 2 500 kr/lag" value={c.fee ?? ""} onChange={(e) => set({ fee: e.target.value })} /></label>
        </div>
        <div className="row">
          <label>Status
            <select value={c.status} onChange={(e) => set({ status: e.target.value as CupStatus })}>
              {CUP_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={c.paid} onChange={(e) => set({ paid: e.target.checked })} /> Betalat</label>
        </div>
        <label>Anteckningar<textarea rows={3} value={c.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} /></label>
        {error && <div className="error">{error}</div>}
        <div className="row end">
          <button type="button" className="btn" onClick={onClose}>Avbryt</button>
          <button className="btn primary" disabled={saving}>{saving ? "Sparar…" : "Spara"}</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}

const COLUMNS: [string, string, string][] = [
  ["Title (döp om till Cup om du vill)", "finns redan", "Cupens namn"],
  [lists.cups.fields.organizer, "En rad text", ""],
  [lists.cups.fields.start, "Datum och tid (bara datum)", "Första dagen"],
  [lists.cups.fields.end, "Datum och tid (bara datum)", "Sista dagen, om flera dagar"],
  [lists.cups.fields.place, "En rad text", ""],
  [lists.cups.fields.link, "Hyperlänk", "Inbjudan"],
  [lists.cups.fields.deadline, "Datum och tid (bara datum)", ""],
  [lists.cups.fields.fee, "En rad text", "t.ex. 2 500 kr/lag"],
  [lists.cups.fields.teams, "Tal", ""],
  [lists.cups.fields.level, "En rad text", "t.ex. 1 Svår, 1 Lätt/Mellan"],
  [lists.cups.fields.status, "Val", CUP_STATUSES.join(", ")],
  [lists.cups.fields.paid, "Ja/Nej", ""],
  [lists.cups.fields.notes, "Flera rader text", ""],
];

function MissingList() {
  return (
    <article className="panel ocups-setup">
      <div className="eyebrow">Ett steg kvar</div>
      <h3>Skapa listan "{lists.cups.name}"</h3>
      <p>Skapa en tom lista med namnet <b>{lists.cups.name}</b> på lagets SharePoint-webbplats (samma som spelarlistan) och lägg till kolumnerna nedan. Appen hittar kolumnerna på namnen, så stavningen ska vara exakt men stora och små bokstäver spelar ingen roll.</p>
      <table>
        <thead><tr><th>Kolumn</th><th>Typ</th><th>Kommentar</th></tr></thead>
        <tbody>{COLUMNS.map(([n, t, c]) => <tr key={n}><td><b>{n}</b></td><td>{t}</td><td>{c}</td></tr>)}</tbody>
      </table>
      <p className="muted">Ladda om sidan när listan finns.</p>
    </article>
  );
}
