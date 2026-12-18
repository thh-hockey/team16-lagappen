import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { data } from "../data";
import { usePerms } from "../roles";
import { ContractPanel } from "./ContractPanel";
import type { FieldValues, ListColumn, Player } from "../types";

const GROUPS: [ListColumn["group"], string][] = [
  ["spelare", "Spelare"],
  ["nivaer", "Nivåer – syns bara för isledare"],
  ["kontakt", "Vårdnadshavare"],
  ["kontrakt", "Kontrakt"],
  ["ovrigt", "Övrigt"],
];

/**
 * Redigera en spelare. Fälten kommer från spelarlistans kolumner i SharePoint, så en ny kolumn i listan dyker upp
 * här av sig själv. Nivåkolumnerna visas bara för isledare. Bara ändrade fält skickas, så ingen skriver över
 * något den inte ser.
 */
export function PlayerEditor({ player, onClose, onSaved, startTab = "uppgifter" }: {
  /** Saknas = ny spelare. */
  player?: Player;
  onClose: () => void;
  onSaved: () => void;
  startTab?: "uppgifter" | "kontrakt";
}) {
  const perms = usePerms();
  const id = player?.id ?? "new";
  const name = player ? `${player.firstName} ${player.lastName}` : "";
  const [tab, setTab] = useState(player ? startTab : "uppgifter");
  const [version, setVersion] = useState(0);
  const [cols, setCols] = useState<ListColumn[] | null>(null);
  const [orig, setOrig] = useState<FieldValues>({});
  const [values, setValues] = useState<FieldValues>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([data.playerColumns(), id === "new" ? Promise.resolve({}) : data.getPlayerFields(id)])
      .then(([c, v]) => { setCols(c); setOrig(v); setValues(v); }, (e: Error) => setError(e.message));
  }, [id, version]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const visible = useMemo(() => (cols ?? []).filter((c) => c.group !== "nivaer" || perms.levels), [cols, perms.levels]);
  const changed = Object.fromEntries(visible.filter((c) => (values[c.name] ?? null) !== (orig[c.name] ?? null)).map((c) => [c.name, values[c.name] ?? null]));
  const dirty = Object.keys(changed).length > 0;

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await data.savePlayerFields(id, changed);
      onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  const set = (k: string, v: FieldValues[string]) => setValues((x) => ({ ...x, [k]: v }));

  return createPortal(
    <div className="modal" onClick={onClose}>
      <form
        className="modal-body form wide editor"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); if (dirty) save(); }}
      >
        <header className="editor-head">
          <div>
            <div className="eyebrow">{id === "new" ? "Ny spelare" : "Ändra spelare"}</div>
            <h3>{String(values.Title ?? name ?? "")}</h3>
          </div>
          <button type="button" className="lane-remove" onClick={onClose} aria-label="Stäng">×</button>
        </header>
        {player && (
          <div className="chips editor-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "uppgifter"} className={`chip${tab === "uppgifter" ? " on" : ""}`} onClick={() => setTab("uppgifter")}>Uppgifter</button>
            <button type="button" role="tab" aria-selected={tab === "kontrakt"} className={`chip${tab === "kontrakt" ? " on" : ""}`} onClick={() => setTab("kontrakt")}>Kontrakt & tröja</button>
          </div>
        )}
        {tab === "kontrakt" && player ? (
          <ContractPanel player={player} onChanged={() => { onSaved(); setVersion((v) => v + 1); }} />
        ) : (<>
        {error && <div className="error">{error}</div>}
        {!cols && !error && <p className="hint">Hämtar spelarlistans fält…</p>}
        {GROUPS.map(([g, title]) => {
          const cs = visible.filter((c) => c.group === g);
          if (!cs.length) return null;
          return (
            <fieldset key={g} className={`editor-group g-${g}`}>
              <legend>{title}</legend>
              {cs.map((c) => <Field key={c.name} col={c} value={values[c.name] ?? null} onChange={(v) => set(c.name, v)} />)}
            </fieldset>
          );
        })}
        <div className="row end editor-foot">
          <span className="muted">{dirty ? `${Object.keys(changed).length} ändring${Object.keys(changed).length > 1 ? "ar" : ""}` : "Inga ändringar"}</span>
          <button type="button" className="btn" onClick={onClose}>Avbryt</button>
          <button className="btn primary" disabled={!dirty || saving}>{saving ? "Sparar…" : "Spara"}</button>
        </div>
        </>)}
      </form>
    </div>,
    document.body,
  );
}

function Field({ col, value, onChange }: { col: ListColumn; value: FieldValues[string]; onChange: (v: FieldValues[string]) => void }) {
  const title = col.description;
  if (col.type === "boolean") {
    return (
      <label className="check" title={title}>
        <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
        {col.label}
      </label>
    );
  }
  if (col.type === "choice" && col.choices?.length && !col.freeText) {
    // Nivåer (1–5 o.d.) som knappar – snabbare än en lista, särskilt i mobilen.
    if (col.group === "nivaer" && col.choices.length <= 6) {
      return (
        <div className="lvl-field" title={title}>
          <span>{col.label.replace(/^niv[åa]\s*/i, "")}</span>
          <div className="lvl-choices" role="radiogroup" aria-label={col.label}>
            {col.choices.map((ch) => (
              <button key={ch} type="button" role="radio" aria-checked={value === ch} className={value === ch ? "on" : ""} onClick={() => onChange(value === ch ? null : ch)}>
                {ch}
              </button>
            ))}
          </div>
        </div>
      );
    }
    return (
      <label title={title}>{col.label}
        <select value={value == null ? "" : String(value)} required={col.required} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">–</option>
          {col.choices.map((ch) => <option key={ch}>{ch}</option>)}
        </select>
      </label>
    );
  }
  const type = col.type === "number" ? "number" : col.type === "date" ? "date" : col.type === "datetime" ? "datetime-local" : "text";
  return (
    <label title={title} className={col.type === "note" ? "wide" : undefined}>{col.label}
      {col.type === "note" ? (
        <textarea rows={3} value={value == null ? "" : String(value)} required={col.required} onChange={(e) => onChange(e.target.value || null)} />
      ) : (
        <input
          type={type}
          step={col.type === "number" ? "any" : undefined}
          list={col.choices?.length ? `ch-${col.name}` : undefined}
          value={value == null ? "" : String(value)}
          required={col.required}
          onChange={(e) => onChange(e.target.value === "" ? null : col.type === "number" ? Number(e.target.value) : e.target.value)}
        />
      )}
      {col.choices?.length ? <datalist id={`ch-${col.name}`}>{col.choices.map((ch) => <option key={ch} value={ch} />)}</datalist> : null}
    </label>
  );
}
