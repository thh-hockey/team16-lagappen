import { useMemo, useState } from "react";
import { PlayerCard } from "../components/PlayerCard";
import { PlayerEditor } from "../components/PlayerEditor";
import { usePerms } from "../roles";
import type { Player, Position } from "../types";
import { POSITION_LABEL, POSITION_ORDER } from "../types";

const plural = (p: Position) => ({ MV: "Målvakter", U: "Utespelare", B: "Backar", F: "Forwards" })[p];

export function Players({ players, onChanged }: { players: Player[]; onChanged: () => void }) {
  const perms = usePerms();
  const [editing, setEditing] = useState<{ player: Player; tab: "uppgifter" | "kontrakt" } | "new" | null>(null);
  const [filter, setFilter] = useState<Position | "alla">("alla");
  const [q, setQ] = useState("");

  const active = useMemo(() => players.filter((p) => p.active), [players]);
  const positions = POSITION_ORDER.filter((pos) => active.some((p) => p.position === pos));
  const shown = active
    .filter((p) => filter === "alla" || p.position === filter)
    .filter((p) => `${p.firstName} ${p.lastName} ${p.number ?? ""}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => POSITION_ORDER.indexOf(a.position) - POSITION_ORDER.indexOf(b.position) || (a.number ?? 99) - (b.number ?? 99));

  return (
    <section>
      <div className="toolbar">
        <h2>Spelare <small>{active.length} st</small></h2>
        <input className="search" placeholder="Sök namn eller nummer…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips">
          {(["alla", ...positions] as const).map((f) => (
            <button key={f} className={`chip${filter === f ? " on" : ""}`} onClick={() => setFilter(f)} title={f === "alla" ? undefined : POSITION_LABEL[f]}>
              {f === "alla" ? "Alla" : plural(f)}
            </button>
          ))}
        </div>
        {perms.edit && <><span className="spacer" /><button className="btn primary" onClick={() => setEditing("new")}>+ Ny spelare</button></>}
      </div>
      <p className="muted hint">
        Klicka på ett kort för att vända det och se mer om spelaren.
        {perms.edit && <> Tryck på <b>Ändra</b> på baksidan för att uppdatera uppgifterna{perms.levels ? " och nivåerna" : ""}.</>}
      </p>
      <div className="idol-grid">
        {shown.map((p) => <PlayerCard key={p.id} player={p} onEdit={(tab) => setEditing({ player: p, tab })} />)}
      </div>
      {editing && (
        <PlayerEditor
          player={editing === "new" ? undefined : editing.player}
          startTab={editing === "new" ? undefined : editing.tab}
          onClose={() => setEditing(null)}
          onSaved={onChanged}
        />
      )}
    </section>
  );
}
