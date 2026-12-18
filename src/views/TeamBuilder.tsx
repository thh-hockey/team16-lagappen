import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PlayerCard } from "../components/PlayerCard";
import { round1 } from "../format";
import { data } from "../data";
import { usePerms } from "../roles";
import { sendMail } from "../data/graph";
import { config, useMockData } from "../config";
import { HARD_TEAM_SIZE, averageLevel, balanceTeams, parseTeam, splitByLevel, teamLabel } from "../teamBalance";
import type { Match, Player, TeamLevel } from "../types";
import { isEvent, POSITION_ORDER, TEAM_LEVELS } from "../types";

const POOL = "pool";
const OUT = "out";

/** Ett lag i uttagningen. `key` är stabil (så att spelare inte byter lag när ett annat lag tas bort). */
interface Team { key: string; level: TeamLevel }
let nextKey = 1;
const newTeam = (level: TeamLevel): Team => ({ key: `t${nextKey++}`, level });

/** Poolspel, cup och träning: ett Svår- och ett Lätt/Mellan-lag. Seriematch: ett lag utan nivå. */
const defaultTeams = (m: Match): Team[] => (isEvent(m.kind) ? [newTeam("Svår"), newTeam("Lätt/Mellan")] : [newTeam("")]);

const levelClass = (l: TeamLevel) => (l === "Svår" ? "level-hard" : l ? "level-easy" : "level-none");

export function TeamBuilder({ match, players, onBack }: { match: Match; players: Player[]; onBack: () => void }) {
  const perms = usePerms();
  /** Föräldrar ser bara lagindelningen. */
  const ro = !perms.edit;
  const active = useMemo(() => players.filter((p) => p.active), [players]);
  const [teams, setTeams] = useState<Team[]>(() => defaultTeams(match));
  const [where, setWhere] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const [saving, setSaving] = useState<"" | "sparar" | "sparat">("");
  const [showCallup, setShowCallup] = useState(false);
  const [canSaveTeams, setCanSaveTeams] = useState(true);

  useEffect(() => { data.matchColumns().then((c) => setCanSaveTeams(c.team)); }, []);

  // Dra och släpp: spelaren som dras hålls här, inte som text. Släpps text som webbläsaren inte tar hand om
  // tolkar Safari (iPhone) den som en adress och lämnar appen – därför stoppas standardbeteendet överallt.
  const dragged = useRef<string | null>(null);
  useEffect(() => {
    const stop = (e: DragEvent) => { if (dragged.current) e.preventDefault(); };
    const end = () => { dragged.current = null; };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    window.addEventListener("dragend", end);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
      window.removeEventListener("dragend", end);
    };
  }, []);

  useEffect(() => {
    data.listCallups(match.id).then((cs) => {
      if (!cs.length) return;
      // Lagen läses ur texten i kolumnen Lag, t.ex. "Lag 2 · Svår".
      const parsed = cs.filter((c) => c.status !== "Kan inte").map((c) => parseTeam(c.team));
      const count = Math.max(1, ...parsed.map((t) => t.index + 1));
      const loaded = Array.from({ length: count }, (_, i) => newTeam(parsed.find((t) => t.index === i)?.level ?? ""));
      const w: Record<string, string> = {};
      for (const c of cs) w[c.playerId] = c.status === "Kan inte" ? OUT : loaded[parseTeam(c.team).index].key;
      setTeams(loaded);
      setWhere(w);
    });
  }, [match.id]);

  const teamKeys = teams.map((t) => t.key);
  // Spelare i ett lag som tagits bort hamnar bland ej uttagna.
  const colOf = (id: string) => (where[id] === OUT || teamKeys.includes(where[id]) ? where[id] : POOL);
  const inCol = (col: string) => active.filter((p) => colOf(p.id) === col);
  const changed = () => setSaving("");

  const pickedPlayer = picked ? active.find((p) => p.id === picked) : undefined;
  useEffect(() => {
    if (!picked) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setPicked(null); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [picked]);
  const move = (id: string, col: string) => { setWhere((w) => ({ ...w, [id]: col })); setPicked(null); changed(); };
  const addTeam = (level: TeamLevel) => { setTeams((ts) => [...ts, newTeam(level)]); changed(); };
  const removeTeam = (key: string) => { setTeams((ts) => ts.filter((t) => t.key !== key)); changed(); };
  const setLevel = (key: string, level: TeamLevel) => { setTeams((ts) => ts.map((t) => (t.key === key ? { ...t, level } : t))); changed(); };

  const autoSplit = (byLevel: boolean) => {
    if (!teams.length) return;
    const available = active.filter((p) => where[p.id] !== OUT);
    const split = byLevel ? splitByLevel(available, teams.map((t) => t.level)) : balanceTeams(available, teams.length);
    const w: Record<string, string> = Object.fromEntries(active.filter((p) => where[p.id] === OUT).map((p) => [p.id, OUT]));
    split.forEach((ps, i) => ps.forEach((p) => (w[p.id] = teams[i].key)));
    setWhere(w);
    changed();
  };

  const labelOf = (key: string) => { const i = teamKeys.indexOf(key); return teamLabel(i, teams[i].level); };

  const save = async () => {
    setSaving("sparar");
    await data.saveCallups(
      match,
      active.filter((p) => colOf(p.id) !== POOL).map((p) => ({
        matchId: match.id, playerId: p.id,
        team: colOf(p.id) === OUT ? "" : labelOf(colOf(p.id)),
        status: colOf(p.id) === OUT ? "Kan inte" : "Kallad",
      })),
    );
    setSaving("sparat");
  };

  const lanes = ro ? teams.map((t) => t.key).filter((k) => inCol(k).length) : [...teams.map((t) => t.key), POOL, OUT];
  const hasLevels = teams.some((t) => t.level);

  return (
    <section className={pickedPlayer ? "has-move-bar" : undefined}>
      <div className="toolbar">
        <button className="btn ghost" onClick={onBack}>← Matcher</button>
        <h2>{match.title} <small>{match.kind} · {new Date(match.date).toLocaleDateString("sv-SE", { weekday: "long", day: "numeric", month: "long" })}</small></h2>
      </div>
      {ro ? (
        <p className="hint">{lanes.length ? "Lagindelningen för matchen." : "Inget lag uttaget än."}</p>
      ) : (<>
      <div className="toolbar">
        <span className="muted">Lägg till lag:</span>
        {TEAM_LEVELS.map((l) => (
          <button key={l} className={`btn add-team ${levelClass(l)}`} onClick={() => addTeam(l)}>+ {l}</button>
        ))}
        {!isEvent(match.kind) && <button className="btn" onClick={() => addTeam("")}>+ Lag</button>}
        <button className="btn" onClick={() => autoSplit(false)} title="Lika starka lag, oavsett lagens nivå.">Fördela jämnt</button>
        {hasLevels && perms.levels && (
          <button className="btn" onClick={() => autoSplit(true)} title={`Svår-lag: de ${HARD_TEAM_SIZE} bästa inkl. bästa målvakten. Övriga lag: jämn fördelning.`}>
            Fördela efter nivå
          </button>
        )}
        <button className="btn" onClick={() => { setWhere({}); changed(); }}>Rensa</button>
        <span className="spacer" />
        <button className="btn" onClick={save} disabled={saving === "sparar"}>{saving === "sparat" ? "✓ Sparat" : saving === "sparar" ? "Sparar…" : "Spara uttagning"}</button>
        <button className="btn primary" onClick={() => setShowCallup(true)}>Skapa kallelse</button>
      </div>
      {!canSaveTeams && (teams.length > 1 || hasLevels) && (
        <p className="error">
          Lagindelningen sparas inte – listan <b>Matcher</b> saknar kolumnen <b>Lag</b>. Uttagningen sparas, men alla
          hamnar i Lag 1 när du öppnar matchen igen. Skapa en textkolumn som heter <b>Lag</b> i listan Matcher.
        </p>
      )}
      <p className="muted hint">
        {hasLevels && perms.levels && `"Fördela jämnt" gör lika starka lag. "Fördela efter nivå" lägger de ${HARD_TEAM_SIZE} bästa (inkl. målvakt) i Svår och resten i Lätt/Mellan. `}
        Har en kallad spelare tackat nej? Tryck på <b>Nej</b> på kortet – det räknas fortfarande som en kallelse i statistiken.
        Flytta en spelare: dra kortet – eller tryck på kortet och välj lag i rutan som dyker upp (enklast i mobilen).
      </p>
      </>)}

      <div className="board" style={{ gridTemplateColumns: `repeat(${lanes.length}, minmax(200px, 1fr))` }}>
        {lanes.map((col) => {
          const ps = inCol(col);
          const team = teams.find((t) => t.key === col);
          const i = team ? teams.indexOf(team) : -1;
          return (
            <div
              key={col}
              className={`lane${team ? ` team ${levelClass(team.level)}` : ""}${col === OUT ? " out" : ""}${picked && colOf(picked) !== col ? " target" : ""}`}
              onDragOver={ro ? undefined : (e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }}
              onDrop={ro ? undefined : (e) => {
                e.preventDefault();
                e.stopPropagation();
                const id = dragged.current;
                dragged.current = null;
                if (id) move(id, col);
              }}
              onClick={() => picked && move(picked, col)}
            >
              <header>
                {team ? (
                  <div className="lane-title">
                    <b>Lag {i + 1}</b>
                    {ro ? (team.level && <span className={`level-tag ${levelClass(team.level)}`}>{team.level}</span>) : <select
                      className={`level-tag ${levelClass(team.level)}`}
                      value={team.level}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setLevel(team.key, e.target.value as TeamLevel)}
                      aria-label={`Nivå för lag ${i + 1}`}
                    >
                      {TEAM_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                      <option value="">Ingen nivå</option>
                    </select>}
                    {!ro && teams.length > 1 && (
                      <button className="lane-remove" title="Ta bort laget (spelarna hamnar bland ej uttagna)" onClick={(e) => { e.stopPropagation(); removeTeam(team.key); }}>×</button>
                    )}
                  </div>
                ) : (
                  <div className="lane-title">
                    <b>{col === POOL ? "Ej kallade" : "Tackat nej"}</b>
                    <small className="muted">{col === POOL ? "räknas inte" : "räknas som kallelse"}</small>
                  </div>
                )}
                <span>{ps.length} st{team && POSITION_ORDER.filter((pos) => ps.some((p) => p.position === pos)).map((pos) => ` · ${pos} ${ps.filter((p) => p.position === pos).length}`).join("")}</span>
                {perms.levels && team && ps.length > 0 && (
                  <div className="lane-avg" title="Lagets snittnivå (spelarnas snitt av skridskor, teknik, skott och spelförståelse)">
                    <small>Snitt</small>
                    <b>{round1(averageLevel(ps))}</b>
                    <meter min={0} max={5} value={averageLevel(ps) ?? 0} />
                  </div>
                )}
              </header>
              <div className="lane-cards">
                {ps.map((p) => (
                  <div
                    key={p.id}
                    draggable={!ro}
                    onDragStart={ro ? undefined : (e) => {
                      dragged.current = p.id;
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("application/x-thh-spelare", p.id);
                    }}
                    onClick={ro ? undefined : (e) => {
                      e.stopPropagation();
                      // Är en spelare vald och man trycker på ett kort i ett annat lag flyttas den dit;
                      // i samma lag byts valet (eller avmarkeras).
                      if (picked && colOf(picked) !== col) move(picked, col);
                      else setPicked(picked === p.id ? null : p.id);
                    }}
                    className={picked === p.id ? "picked" : ""}
                  >
                    <PlayerCard player={p} compact />
                    {!ro && col !== POOL && (
                      <button
                        className={`decline${col === OUT ? " undo" : ""}`}
                        title={col === OUT ? "Ångra – tillbaka till ej kallade" : "Spelaren har tackat nej (räknas som kallelse)"}
                        onClick={(e) => { e.stopPropagation(); move(p.id, col === OUT ? POOL : OUT); }}
                      >
                        {col === OUT ? "↩" : "Nej"}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Portal till <body>: sektionens inglidningsanimation skulle annars låsa den fasta rutan till sektionen. */}
      {pickedPlayer && createPortal(
        <div className="move-bar" role="dialog" aria-label={`Flytta ${pickedPlayer.firstName} ${pickedPlayer.lastName}`}>
          <div className="move-head">
            <span className="eyebrow">Flytta</span>
            <b>#{pickedPlayer.number ?? "–"} {pickedPlayer.firstName} {pickedPlayer.lastName}</b>
            <button className="lane-remove" onClick={() => setPicked(null)} aria-label="Avbryt">×</button>
          </div>
          <div className="move-targets">
            {lanes.filter((c) => c !== colOf(pickedPlayer.id)).map((c) => {
              const t = teams.find((x) => x.key === c);
              return (
                <button
                  key={c}
                  className={`btn${t ? ` add-team ${levelClass(t.level)}` : ""}${c === OUT ? " decline" : ""}`}
                  onClick={() => move(pickedPlayer.id, c)}
                >
                  {t ? labelOf(c) : c === POOL ? "Ej kallade" : "Tackat nej"}
                </button>
              );
            })}
          </div>
          <p className="muted">…eller scrolla och tryck var som helst i laget.</p>
        </div>,
        document.body,
      )}

      {showCallup && (
        <CallupDialog
          match={match}
          players={active}
          teams={teams.map((t, i) => ({ label: teamLabel(i, t.level), players: inCol(t.key) }))}
          onClose={() => setShowCallup(false)}
        />
      )}
    </section>
  );
}

function CallupDialog({ match, players, teams, onClose }: { match: Match; players: Player[]; teams: { label: string; players: Player[] }[]; onClose: () => void }) {
  const date = new Date(match.date).toLocaleDateString("sv-SE", { weekday: "long", day: "numeric", month: "long" });
  const text = [
    `Kallelse: ${match.kind === "Seriematch" ? match.title : `${match.kind} – ${match.title}`}`,
    `${date[0].toUpperCase() + date.slice(1)}${match.meetTime ? `, samling kl ${match.meetTime}` : ""}${match.venue ? ` – ${match.venue}` : ""}`,
    "",
    ...teams.flatMap((t) =>
      t.players.length ? [`${t.label}:`, ...t.players.map((p) => `  #${p.number ?? "–"} ${p.firstName} ${p.lastName}${p.position === "MV" ? " (MV)" : ""}`), ""] : []),
    match.notes ?? "",
    "",
    "Meddela snarast om ditt barn inte kan delta. /Ledarna THH Team 16",
  ].join("\n");
  const [body, setBody] = useState(text);
  const [status, setStatus] = useState("");
  const called = new Set(teams.flatMap((t) => t.players.map((p) => p.id)));
  const emails = [...new Set(players.filter((p) => called.has(p.id)).flatMap((p) => p.guardianEmails))];
  const subject = `Kallelse: ${match.title}`;

  const send = async () => {
    if (useMockData) { window.location.href = `mailto:?bcc=${emails.join(",")}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`; return; }
    setStatus("Skickar…");
    try {
      await sendMail(emails, subject, `<div style="white-space:pre-wrap;font:15px/1.6 Arial,sans-serif;color:#333;padding-bottom:12px">${body.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)}</div>`, false, "Kallelse");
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
          <button className="btn primary" onClick={send} disabled={!emails.length} title={config.mailFrom ? `Skickas från ${config.mailFrom}` : undefined}>Skicka mejl</button>
        </div>
      </div>
    </div>
  );
}
