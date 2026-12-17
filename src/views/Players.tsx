import { useMemo, useState } from "react";
import { PlayerCard } from "../components/PlayerCard";
import type { Player, Position } from "../types";
import { POSITION_LABEL } from "../types";

const dots = (level?: number) => {
  const n = Math.min(5, Math.max(0, Math.round(level ?? 0)));
  return "●".repeat(n) + "○".repeat(5 - n);
};

export function Players({ players }: { players: Player[] }) {
  const [filter, setFilter] = useState<Position | "alla">("alla");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Player | null>(null);

  const shown = useMemo(
    () =>
      players
        .filter((p) => p.active && (filter === "alla" || p.position === filter))
        .filter((p) => `${p.firstName} ${p.lastName} ${p.number ?? ""}`.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => "MVBF".indexOf(a.position) - "MVBF".indexOf(b.position) || (a.number ?? 99) - (b.number ?? 99)),
    [players, filter, q],
  );

  return (
    <section>
      <div className="toolbar">
        <h2>Spelare <small>{players.filter((p) => p.active).length} st</small></h2>
        <input className="search" placeholder="Sök namn eller nummer…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips">
          {(["alla", "MV", "B", "F"] as const).map((f) => (
            <button key={f} className={`chip${filter === f ? " on" : ""}`} onClick={() => setFilter(f)}>
              {f === "alla" ? "Alla" : POSITION_LABEL[f] + "ar"}
            </button>
          ))}
        </div>
      </div>
      <div className="idol-grid">
        {shown.map((p) => <PlayerCard key={p.id} player={p} onClick={() => setOpen(p)} />)}
      </div>
      {open && (
        <div className="modal" onClick={() => setOpen(null)}>
          <div className="modal-body" onClick={(e) => e.stopPropagation()}>
            <PlayerCard player={open} />
            <dl className="details">
              <dt>Position</dt><dd>{POSITION_LABEL[open.position]}</dd>
              <dt>Född</dt><dd>{open.birthYear ?? "–"}</dd>
              <dt>Nivå</dt><dd>{dots(open.level)}{open.level != null && ` (${Math.round(open.level * 100) / 100})`}</dd>
              <dt>Kallelser / matcher</dt><dd>{open.callupCount ?? 0} / {open.gameCount ?? 0}</dd>
              <dt>Vårdnadshavare</dt><dd>{open.guardianEmails.join(", ") || "–"}</dd>
            </dl>
            <button className="btn" onClick={() => setOpen(null)}>Stäng</button>
          </div>
        </div>
      )}
    </section>
  );
}
