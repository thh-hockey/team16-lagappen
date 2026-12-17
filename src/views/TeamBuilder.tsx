import { useEffect, useMemo, useState } from "react";
import { PlayerCard } from "../components/PlayerCard";
import { data } from "../data";
import { sendMail } from "../data/graph";
import { useMockData } from "../config";
import { balanceTeams, strength } from "../teamBalance";
import type { Match, Player } from "../types";
import { POSITION_ORDER } from "../types";

const POOL = "Ej uttagna";
const OUT = "Kan inte";
const teamNames = (n: number) => Array.from({ length: n }, (_, i) => `Lag ${i + 1}`);

export function TeamBuilder({ match, players, onBack }: { match: Match; players: Player[]; onBack: () => void }) {
  const active = useMemo(() => players.filter((p) => p.active), [players]);
  const [teamCount, setTeamCount] = useState(match.kind === "Poolspel" ? 2 : 1);
  const [where, setWhere] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const [saving, setSaving] = useState<"" | "sparar" | "sparat">("");
  const [showCallup, setShowCallup] = useState(false);
  const [canSaveTeams, setCanSaveTeams] = useState(true);

  useEffect(() => { data.canSaveTeams().then(setCanSaveTeams); }, []);

  useEffect(() => {
    data.listCallups(match.id).then((cs) => {
      if (!cs.length) return;
      const w: Record<string, string> = {};
      for (const c of cs) w[c.playerId] = c.status === "Kan inte" ? OUT : c.team;
      setWhere(w);
      setTeamCount(Math.max(1, new Set(cs.filter((c) => c.status !== "Kan inte").map((c) => c.team)).size));
    });
  }, [match.id]);

  const columns = [...teamNames(teamCount), POOL, OUT];
  // Spelare i ett lag som inte längre finns (färre lag valt) hamnar bland ej uttagna.
  const colOf = (id: string) => (columns.includes(where[id]) ? where[id] : POOL);
  const inCol = (col: string) => active.filter((p) => colOf(p.id) === col);

  const move = (id: string, col: string) => { setWhere((w) => ({ ...w, [id]: col })); setPicked(null); setSaving(""); };

  const autoBalance = () => {
    const available = active.filter((p) => where[p.id] !== OUT);
    const teams = balanceTeams(available, teamCount);
    const w: Record<string, string> = Object.fromEntries(active.filter((p) => where[p.id] === OUT).map((p) => [p.id, OUT]));
    teams.forEach((t, i) => t.forEach((p) => (w[p.id] = `Lag ${i + 1}`)));
    setWhere(w);
    setSaving("");
  };

  const save = async () => {
    setSaving("sparar");
    await data.saveCallups(
      match.id,
      active.filter((p) => where[p.id] && where[p.id] !== POOL).map((p) => ({
        matchId: match.id, playerId: p.id,
        team: where[p.id] === OUT ? "" : where[p.id],
        status: where[p.id] === OUT ? "Kan inte" : "Kallad",
      })),
    );
    setSaving("sparat");
  };

  return (
    <section>
      <div className="toolbar">
        <button className="btn ghost" onClick={onBack}>← Matcher</button>
        <h2>{match.title} <small>{new Date(match.date).toLocaleDateString("sv-SE", { weekday: "long", day: "numeric", month: "long" })}</small></h2>
      </div>
      <div className="toolbar">
        <label className="inline">Antal lag
          <select value={teamCount} onChange={(e) => setTeamCount(Number(e.target.value))}>
            {[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        <button className="btn" onClick={autoBalance}>⚖️ Fördela jämnt</button>
        <button className="btn" onClick={() => { setWhere({}); setSaving(""); }}>Rensa</button>
        <span className="spacer" />
        <button className="btn" onClick={save} disabled={saving === "sparar"}>{saving === "sparat" ? "✓ Sparat" : saving === "sparar" ? "Sparar…" : "Spara uttagning"}</button>
        <button className="btn primary" onClick={() => setShowCallup(true)}>✉️ Skapa kallelse</button>
      </div>
      {!canSaveTeams && teamCount > 1 && (
        <p className="error">
          Lagindelningen sparas inte – listan <b>Matcher</b> saknar kolumnen <b>Lag</b>. Uttagningen sparas, men alla
          hamnar i Lag 1 när du öppnar matchen igen. Skapa en textkolumn som heter <b>Lag</b> i listan Matcher.
        </p>
      )}
      <p className="muted hint">Dra spelarkorten mellan lagen – eller tryck på ett kort och sedan på ett lag (fungerar i mobilen).</p>

      <div className="board" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(180px, 1fr))` }}>
        {columns.map((col) => {
          const ps = inCol(col);
          const isTeam = col.startsWith("Lag");
          return (
            <div
              key={col}
              className={`lane${isTeam ? " team" : ""}${col === OUT ? " out" : ""}${picked ? " target" : ""}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => move(e.dataTransfer.getData("text/plain"), col)}
              onClick={() => picked && move(picked, col)}
            >
              <header>
                <b>{col}</b>
                <span>{ps.length} st{isTeam && POSITION_ORDER.filter((pos) => ps.some((p) => p.position === pos)).map((pos) => ` · ${pos} ${ps.filter((p) => p.position === pos).length}`).join("")}</span>
                {isTeam && ps.length > 0 && <meter min={0} max={5} value={strength(ps) / ps.length} title="Snittnivå" />}
              </header>
              <div className="lane-cards">
                {ps.map((p) => (
                  <div
                    key={p.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", p.id)}
                    onClick={(e) => { e.stopPropagation(); setPicked(picked === p.id ? null : p.id); }}
                    className={picked === p.id ? "picked" : ""}
                  >
                    <PlayerCard player={p} compact />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {showCallup && <CallupDialog match={match} players={active} where={where} teams={teamNames(teamCount)} onClose={() => setShowCallup(false)} />}
    </section>
  );
}

function CallupDialog({ match, players, where, teams, onClose }: { match: Match; players: Player[]; where: Record<string, string>; teams: string[]; onClose: () => void }) {
  const date = new Date(match.date).toLocaleDateString("sv-SE", { weekday: "long", day: "numeric", month: "long" });
  const text = [
    `Kallelse: ${match.title}`,
    `${date[0].toUpperCase() + date.slice(1)}${match.meetTime ? `, samling kl ${match.meetTime}` : ""}${match.venue ? ` – ${match.venue}` : ""}`,
    "",
    ...teams.flatMap((t) => {
      const ps = players.filter((p) => where[p.id] === t);
      return ps.length ? [`${t}:`, ...ps.map((p) => `  #${p.number ?? "–"} ${p.firstName} ${p.lastName}${p.position === "MV" ? " (MV)" : ""}`), ""] : [];
    }),
    match.notes ?? "",
    "",
    "Meddela snarast om ditt barn inte kan delta. /Ledarna THH Team 16",
  ].join("\n");
  const [body, setBody] = useState(text);
  const [status, setStatus] = useState("");
  const emails = [...new Set(players.filter((p) => teams.includes(where[p.id])).flatMap((p) => p.guardianEmails))];

  const send = async () => {
    if (useMockData) { window.location.href = `mailto:?bcc=${emails.join(",")}&subject=${encodeURIComponent("Kallelse: " + match.title)}&body=${encodeURIComponent(body)}`; return; }
    setStatus("Skickar…");
    try {
      await sendMail(emails, `Kallelse: ${match.title}`, `<pre style="font:15px/1.5 system-ui">${body.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)}</pre>`);
      setStatus(`✓ Skickat till ${emails.length} adresser`);
    } catch (e) { setStatus("Kunde inte skicka: " + (e as Error).message); }
  };

  return (
    <div className="modal" onClick={onClose}>
      <div className="modal-body form wide" onClick={(e) => e.stopPropagation()}>
        <h3>Kallelse – {match.title}</h3>
        <textarea rows={16} value={body} onChange={(e) => setBody(e.target.value)} />
        <p className="muted">Går som dold kopia till {emails.length} vårdnadshavare.</p>
        <div className="row end">
          <span className="muted">{status}</span>
          <button className="btn" onClick={() => navigator.clipboard.writeText(body).then(() => setStatus("✓ Kopierat – klistra in i Teams/Laget.se"))}>Kopiera text</button>
          <button className="btn primary" onClick={send} disabled={!emails.length}>Skicka mejl</button>
        </div>
      </div>
    </div>
  );
}
