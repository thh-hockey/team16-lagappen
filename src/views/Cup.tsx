import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { config, useMockData } from "../config";
import { cupAppClub, cupAppTeams, isHardLevel, loadCupApp, syncIssues, teamLabel, type CupAppData, type CupAppEvent } from "../cupApp";
import { data } from "../data";
import { sendMail } from "../data/graph";
import type { CupClub, Match, OtherCup } from "../types";
import { OtherCups } from "./OtherCups";
import { PayReminder } from "../components/PayReminder";
import { cupFee, isHostClub, kr, payingClubs } from "../cupMail";

type Sub = "anmalda" | "ekonomi" | "grupper" | "schema";
const CUP_NAME = "THH Team 16 Cup";
const n = (s?: string) => { const x = parseInt(s ?? "", 10); return Number.isFinite(x) ? x : 0; };

/**
 * Vår cup – planering av THH Team 16 Cup. Anmälda föreningar och betalningar kommer från listan "THH Cup"
 * (anmälningsformuläret). Grupper och spelschema läses från Cup-appen så att båda apparna visar samma sak –
 * de ändras i Cup-appen, aldrig härifrån.
 */
export type CupView = "var" | "andra";

/** Fliken Cup: vår egen cup och andra cuper som laget åker på. */
export function Cup({ view, onView, matches, onTakeOut }: {
  view: CupView; onView: (v: CupView) => void; matches: Match[]; onTakeOut: (c: OtherCup) => Promise<void>;
}) {
  return (
    <>
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={view === "var"} className={view === "var" ? "on" : ""} onClick={() => onView("var")}>{CUP_NAME}</button>
        <button role="tab" aria-selected={view === "andra"} className={view === "andra" ? "on" : ""} onClick={() => onView("andra")}>Andra cuper</button>
      </div>
      {view === "var" ? <OurCup /> : <section className="cup"><OtherCups matches={matches} onTakeOut={onTakeOut} /></section>}
    </>
  );
}

function OurCup() {
  const [sub, setSub] = useState<Sub>("anmalda");
  const [clubs, setClubs] = useState<CupClub[] | null>(null);
  const [cupApp, setCupApp] = useState<CupAppData | null>(null);
  const [cupAppError, setCupAppError] = useState("");
  const [choices, setChoices] = useState<{ teamCount: string[]; level: string[] }>({ teamCount: ["1", "2", "3"], level: [] });
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<CupClub | "new" | null>(null);
  const [mailing, setMailing] = useState(false);
  const [reminding, setReminding] = useState(false);
  const [print, setPrint] = useState<"grupper" | "schema" | null>(null);

  const load = () => data.listCupClubs().then((cs) => setClubs(cs.sort((a, b) => a.name.localeCompare(b.name, "sv"))), (e: Error) => setError(e.message));
  useEffect(() => {
    load();
    data.cupChoices().then(setChoices, () => {});
    loadCupApp().then(setCupApp, (e: Error) => setCupAppError(e.message));
  }, []);

  useEffect(() => {
    if (!print) return;
    const done = () => setPrint(null);
    window.addEventListener("afterprint", done);
    const t = setTimeout(() => window.print(), 150);
    return () => { clearTimeout(t); window.removeEventListener("afterprint", done); };
  }, [print]);

  const togglePaid = async (c: CupClub) => {
    setClubs((cs) => cs!.map((x) => (x.id === c.id ? { ...x, paid: !c.paid } : x)));
    try { await data.saveCupClub(c.id, { paid: !c.paid }); } catch (e) { setError((e as Error).message); load(); }
  };

  const remove = async (c: CupClub) => {
    if (!confirm(`Ta bort ${c.name} från cupen?`)) return;
    try { await data.deleteCupClub(c.id); await load(); } catch (e) { setError((e as Error).message); }
  };

  const appUrl = cupApp?.appUrl ?? "https://claessoderstrom.github.io/thhteam16cup/";
  const needsApp = sub === "grupper" || sub === "schema";

  return (
    <section className="cup">
      <div className="toolbar">
        <h2>{cupApp?.name ?? CUP_NAME}</h2>
        <div className="chips">
          {([["anmalda", "Anmälda lag"], ["ekonomi", "Ekonomi"], ["grupper", "Grupper"], ["schema", "Spelschema"]] as [Sub, string][]).map(([k, l]) => (
            <button key={k} className={`chip${sub === k ? " on" : ""}`} onClick={() => setSub(k)}>{l}</button>
          ))}
        </div>
        <span className="spacer" />
        {(sub === "anmalda" || sub === "ekonomi") && <>
          <button className="btn" onClick={() => setMailing(true)} disabled={!clubs?.some((c) => c.email)}>Mejla föreningarna</button>
          <button className="btn" onClick={() => setReminding(true)} disabled={!clubs?.some((c) => c.email && !c.paid && !isHostClub(c))}>Skicka påminnelse om betalning</button>
          <button className="btn primary" onClick={() => setEditing("new")}>+ Förening</button>
        </>}
        {needsApp && <>
          <a className="btn" href={appUrl} target="_blank" rel="noreferrer">Öppna Cup-appen</a>
          <button className="btn" onClick={() => setPrint(sub === "grupper" ? "grupper" : "schema")} disabled={!cupApp}>Skriv ut / PDF</button>
        </>}
      </div>
      {error && <div className="error">{error}</div>}
      {needsApp && cupAppError && <div className="error">{cupAppError}</div>}
      {needsApp && !cupApp && !cupAppError && <p className="hint">Hämtar från Cup-appen…</p>}
      {!clubs && !error && sub === "anmalda" && <p className="hint">Hämtar anmälda föreningar…</p>}
      {clubs && sub === "anmalda" && <Registered clubs={clubs} cupApp={cupApp} onPaid={togglePaid} onEdit={setEditing} onDelete={remove} />}
      {cupApp && sub === "grupper" && <Groups d={cupApp} />}
      {cupApp && sub === "schema" && <Schedule d={cupApp} />}
      {clubs && sub === "ekonomi" && <Finance clubs={clubs} onPaid={togglePaid} onRemind={() => setReminding(true)} />}

      {editing && (
        <ClubEditor club={editing === "new" ? undefined : editing} choices={choices} onClose={() => setEditing(null)} onSaved={load} />
      )}
      {mailing && clubs && <MailClubs clubs={clubs} onClose={() => setMailing(false)} />}
      {reminding && clubs && <PayReminder clubs={clubs} cupApp={cupApp} cupName={CUP_NAME} onClose={() => setReminding(false)} />}
      {print && cupApp && createPortal(
        <div className="print-area">
          {print === "grupper" ? <Groups d={cupApp} printing /> : <Schedule d={cupApp} printing />}
        </div>,
        document.body,
      )}
    </section>
  );
}

function Registered({ clubs, cupApp, onPaid, onEdit, onDelete }: {
  clubs: CupClub[]; cupApp: CupAppData | null; onPaid: (c: CupClub) => void; onEdit: (c: CupClub) => void; onDelete: (c: CupClub) => void;
}) {
  const [filter, setFilter] = useState<"alla" | "obetalt">("alla");
  // Vi själva (THH) betalar inget och räknas inte i betalningarna.
  const paying = payingClubs(clubs);
  const paid = paying.filter((c) => c.paid).length;
  const levels = clubs.flatMap((c) => c.levels.slice(0, c.teamCount));
  const hard = levels.filter(isHardLevel).length;
  const teamCount = clubs.reduce((s, c) => s + c.teamCount, 0);
  const allergies = clubs.filter((c) => c.allergies?.trim() && !/^(nej|inga?|-|–)$/i.test(c.allergies.trim()));
  const shown = filter === "obetalt" ? paying.filter((c) => !c.paid) : clubs;
  const issues = useMemo(() => (cupApp ? syncIssues(cupApp, clubs) : []), [cupApp, clubs]);

  return (
    <>
      <div className="cup-tiles">
        <div><b>{clubs.length}</b><span>Föreningar</span></div>
        <div><b>{teamCount}</b><span>Lag</span><small>{teamCount - hard} Lätt/Medel · {hard} Svår</small></div>
        <div><b>{clubs.reduce((s, c) => s + n(c.players), 0)}</b><span>Spelare</span></div>
        <div><b>{clubs.reduce((s, c) => s + n(c.leaders), 0)}</b><span>Ledare</span></div>
        <div className={paid === paying.length ? "ok" : "warn"}><b>{paid}/{paying.length}</b><span>Betalat</span><small>{kr(paying.filter((c) => c.paid).reduce((s, c) => s + cupFee(c).total, 0))} av {kr(paying.reduce((s, c) => s + cupFee(c).total, 0))}</small></div>
      </div>

      {cupApp && (
        <article className={`panel cup-sync${issues.length ? " warn" : " ok"}`}>
          <div className="eyebrow">Synk med Cup-appen</div>
          {issues.length ? <>
            <h3>{issues.length} {issues.length === 1 ? "skillnad" : "skillnader"}</h3>
            <ul>{issues.map((t) => <li key={t}>{t}</li>)}</ul>
            <p className="muted">Lagappen ändrar inget i Cup-appen – rätta i listan här eller i Cup-appens data.</p>
          </> : <h3>✓ Listan och Cup-appen stämmer överens</h3>}
        </article>
      )}

      {allergies.length > 0 && (
        <article className="panel cup-allergies">
          <div className="eyebrow">Till köket</div>
          <h3>Allergier</h3>
          <ul>{allergies.map((c) => <li key={c.id}><b>{c.name}:</b> {c.allergies}</li>)}</ul>
        </article>
      )}

      <div className="toolbar">
        <div className="chips">
          <button className={`chip${filter === "alla" ? " on" : ""}`} onClick={() => setFilter("alla")}>Alla</button>
          <button className={`chip${filter === "obetalt" ? " on" : ""}`} onClick={() => setFilter("obetalt")}>Ej betalat ({paying.length - paid})</button>
        </div>
      </div>
      <div className="cup-clubs">
        {shown.map((c) => {
          const club = cupApp && cupAppClub(cupApp, c.name);
          const appTeams = cupApp && club ? cupAppTeams(cupApp, club) : [];
          const room = cupApp && club ? cupApp.lockerRooms[club] : undefined;
          return (
            <article key={c.id} className={`cup-club${c.paid ? " paid" : ""}`}>
              <header>
                <h3>{c.name}</h3>
                {isHostClub(c) ? <span className="pill">Arrangör</span> : (
                  <button className={`paid-btn${c.paid ? " on" : ""}`} onClick={() => onPaid(c)} aria-pressed={c.paid}>
                    {c.paid ? "✓ Betalat" : "Ej betalat"}
                  </button>
                )}
              </header>
              <div className="cup-teams">
                {Array.from({ length: c.teamCount }, (_, i) => {
                  const level = c.levels[i] ?? "";
                  const group = appTeams.find((t) => t.nr === i + 1)?.group;
                  return (
                    <span key={i} className={`cup-team ${isHardLevel(level) ? "hard" : "easy"}`}>
                      Lag {i + 1} · {level || "nivå saknas"}{group && <b>Grupp {group}</b>}
                    </span>
                  );
                })}
              </div>
              <dl>
                <div><dt>Spelare / ledare</dt><dd>{c.players || "–"} / {c.leaders || "–"}</dd></div>
                <div><dt>Avgift</dt>{isHostClub(c) ? <dd className="muted">Arrangör – ingen avgift</dd> : <dd className={c.paid ? "fee paid" : "fee"}><Fee c={c} /></dd>}</div>
                <div><dt>Kontakt</dt><dd>{c.contact || "–"}{c.email && <> · <a href={`mailto:${c.email}`}>{c.email}</a></>}</dd></div>
                {c.allergies && <div><dt>Allergier</dt><dd>{c.allergies}</dd></div>}
                {club && <div><dt>Omklädningsrum</dt><dd>{room ?? "Meddelas senare"}</dd></div>}
              </dl>
              <footer>
                <button className="btn ghost" onClick={() => onEdit(c)}>Ändra</button>
                <button className="btn ghost" onClick={() => onDelete(c)}>Ta bort</button>
              </footer>
            </article>
          );
        })}
      </div>
      {!clubs.length && <p className="hint">Inga anmälda föreningar ännu. Anmälningarna kommer från formuläret – eller lägg till en förening själv.</p>}
    </>
  );
}

/** Föreningens avgift med uppdelning, som i anmälningsmejlet. */
function Fee({ c }: { c: CupClub }) {
  const f = cupFee(c);
  const parts = [`${kr(f.teamFee)} lag`, `${kr(f.playerFee)} spelare`, ...(f.leaderFee ? [`${kr(f.leaderFee)} extra ledare`] : [])];
  return <><b>{kr(f.total)}</b> <small>({parts.join(" + ")})</small></>;
}

/** Ekonomi: vad cupen drar in, vad som har betalats och vad som är kvar att få in. */
function Finance({ clubs, onPaid, onRemind }: { clubs: CupClub[]; onPaid: (c: CupClub) => void; onRemind: () => void }) {
  const host = clubs.filter(isHostClub);
  const rows = payingClubs(clubs).map((c) => ({ c, f: cupFee(c) })).sort((a, b) => Number(a.c.paid) - Number(b.c.paid) || b.f.total - a.f.total);
  const sum = (list: typeof rows, k: "total" | "teamFee" | "playerFee" | "leaderFee") => list.reduce((s, r) => s + r.f[k], 0);
  const paid = rows.filter((r) => r.c.paid), open = rows.filter((r) => !r.c.paid);
  const total = sum(rows, "total"), inn = sum(paid, "total"), left = total - inn;
  const pct = total ? Math.round((inn / total) * 100) : 0;
  const missing = rows.filter((r) => !n(r.c.players));
  return (
    <>
      <div className="cup-tiles">
        <div><b>{kr(total)}</b><span>Totalt</span><small>{rows.length} föreningar · {rows.reduce((s, r) => s + r.f.teams, 0)} lag</small></div>
        <div className="ok"><b>{kr(inn)}</b><span>Inbetalt</span><small>{paid.length} föreningar</small></div>
        <div className={left ? "warn" : "ok"}><b>{kr(left)}</b><span>Kvar att få in</span><small>{open.length} föreningar</small></div>
      </div>
      <article className="panel fin-progress">
        <div className="fin-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>
        <p><b>{pct} %</b> inbetalt{open.length > 0 && <> · <button className="link" onClick={onRemind}>Skicka påminnelse om betalning →</button></>}</p>
      </article>
      <article className="panel fin-parts">
        <div className="eyebrow">Fördelning</div>
        <dl>
          <div><dt>Lagavgifter</dt><dd>{kr(sum(rows, "teamFee"))}</dd></div>
          <div><dt>Spelaravgifter</dt><dd>{kr(sum(rows, "playerFee"))} <small>({rows.reduce((s, r) => s + r.f.players, 0)} spelare)</small></dd></div>
          <div><dt>Extra ledare</dt><dd>{kr(sum(rows, "leaderFee"))} <small>({rows.reduce((s, r) => s + r.f.extraLeaders, 0)} ledare)</small></dd></div>
        </dl>
        {host.length > 0 && <p className="muted fin-note">{host.map((c) => c.name).join(", ")} är arrangör och betalar ingen avgift – räknas inte med här.</p>}
        {missing.length > 0 && <p className="fin-warn">⚠ Antal spelare saknas för {missing.map((r) => r.c.name).join(", ")} – deras belopp gäller bara lagavgiften.</p>}
      </article>
      <div className="fin-table-wrap">
        <table className="fin-table">
          <thead><tr><th>Förening</th><th>Lag</th><th>Spelare</th><th>Ledare</th><th className="num">Belopp</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map(({ c, f }) => (
              <tr key={c.id} className={c.paid ? "paid" : ""}>
                <td><b>{c.name}</b></td>
                <td>{f.teams}</td>
                <td>{f.players}</td>
                <td>{f.leaders}{f.extraLeaders > 0 && <small> ({f.extraLeaders} extra)</small>}</td>
                <td className="num">{kr(f.total)}</td>
                <td><button className={`paid-btn${c.paid ? " on" : ""}`} onClick={() => onPaid(c)} aria-pressed={c.paid}>{c.paid ? "✓ Betalat" : "Ej betalat"}</button></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td>Inbetalt</td><td /><td /><td /><td className="num">{kr(inn)}</td><td /></tr>
            <tr><td>Kvar att få in</td><td /><td /><td /><td className="num">{kr(left)}</td><td /></tr>
            <tr className="sum"><td>Totalt</td><td>{rows.reduce((s, r) => s + r.f.teams, 0)}</td><td>{rows.reduce((s, r) => s + r.f.players, 0)}</td><td>{rows.reduce((s, r) => s + r.f.leaders, 0)}</td><td className="num">{kr(total)}</td><td /></tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}

function Groups({ d, printing }: { d: CupAppData; printing?: boolean }) {
  const letters = Object.keys(d.groups).sort();
  return (
    <>
      {printing ? <h1>{d.name} – Gruppindelning</h1> : <p className="hint">Från Cup-appen. Ändringar görs där.</p>}
      <div className="cup-groups">
        {letters.map((g) => {
          const ts = Object.entries(d.teams).filter(([, t]) => t.group === g);
          return (
            <article key={g} className={`cup-group ${isHardLevel(d.groups[g].level) ? "hard" : "easy"}`}>
              <h3>{d.groups[g].name}</h3>
              <ol>{ts.map(([id, t]) => <li key={id} className={t.club === "THH" ? "thh" : undefined}>{t.club} – {t.team}</li>)}</ol>
            </article>
          );
        })}
      </div>
    </>
  );
}

const BREAK_TEXT: Record<string, string> = { resurface: "Spolning", puck: "Puckkastning" };

function Schedule({ d, printing }: { d: CupAppData; printing?: boolean }) {
  const [team, setTeam] = useState("");
  const options = Object.keys(d.teams).sort((a, b) => teamLabel(d, a).localeCompare(teamLabel(d, b), "sv"));
  const plays = (e: CupAppEvent) =>
    e.type === "round" ? e.games.some((g) => g[2] === team || g[3] === team)
    : e.type === "lunch" ? e.teams.some(([t]) => t === team) : false;
  return (
    <>
      {printing ? (
        <>
          <h1>{d.name} – Spelschema</h1>
          <p>{d.rules.join(" · ")}</p>
        </>
      ) : (
        <div className="toolbar">
          <p className="hint">Från Cup-appen. {d.rules.join(" · ")}</p>
          <span className="spacer" />
          <label className="inline">Visa lag
            <select value={team} onChange={(e) => setTeam(e.target.value)}>
              <option value="">Alla lag</option>
              {options.map((id) => <option key={id} value={id}>{teamLabel(d, id)}</option>)}
            </select>
          </label>
        </div>
      )}
      <div className="cup-schedule">
        {d.schedule.map((e, i) => {
          const dim = team && !plays(e) ? " dim" : "";
          if (e.type === "round") {
            const hard = e.games.some((g) => isHardLevel(d.groups[g[1]]?.level));
            return (
              <div key={i} className={`sch-round ${hard ? "hard" : "easy"}${dim}`}>
                <h4><span>{e.start}–{e.end}</span> Omgång {e.no}</h4>
                {e.games.map((g) => (
                  <p key={g[0]} className={team && (g[2] === team || g[3] === team) ? "mine" : undefined}>
                    <i>Plan {g[0]}</i> <small>{d.groups[g[1]]?.name ?? `Grupp ${g[1]}`}</small> {teamLabel(d, g[2])} – {teamLabel(d, g[3])}
                  </p>
                ))}
              </div>
            );
          }
          if (e.type === "lunch") {
            return (
              <div key={i} className={`sch-break lunch${dim}`}>
                <span>{e.start}</span> Lunch: {e.teams.map(([t]) => teamLabel(d, t)).join(", ")}
              </div>
            );
          }
          return (
            <div key={i} className={`sch-break ${e.type}${team ? " dim" : ""}`}>
              <span>{e.start}–{e.end}</span> {BREAK_TEXT[e.type] ?? e.type}
            </div>
          );
        })}
      </div>
    </>
  );
}

function ClubEditor({ club, choices, onClose, onSaved }: {
  club?: CupClub; choices: { teamCount: string[]; level: string[] }; onClose: () => void; onSaved: () => void;
}) {
  const [c, setC] = useState<CupClub>(club ?? { id: "new", name: "", teamCount: 1, levels: [], paid: false });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const levels = choices.level.length ? choices.level : ["Lätt/Medel", "Svår"];
  const set = (p: Partial<CupClub>) => setC((x) => ({ ...x, ...p }));

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const changes: Partial<CupClub> = {};
      const keys: (keyof CupClub)[] = ["name", "teamCount", "players", "leaders", "allergies", "contact", "email", "paid"];
      for (const k of keys) if (!club || c[k] !== club[k]) (changes as Record<string, unknown>)[k] = c[k] ?? "";
      if (!club || c.levels.join("|") !== club.levels.join("|")) changes.levels = [0, 1, 2].map((i) => (i < c.teamCount ? c.levels[i] : undefined));
      await data.saveCupClub(club?.id ?? "new", changes);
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
        <div className="eyebrow">{club ? "Ändra förening" : "Ny förening"}</div>
        <label>Förening<input required value={c.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <div className="row">
          <label>Antal lag
            <select value={String(c.teamCount)} onChange={(e) => set({ teamCount: Number(e.target.value) })}>
              {(choices.teamCount.length ? choices.teamCount : ["1", "2", "3"]).map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label>Spelare<input value={c.players ?? ""} onChange={(e) => set({ players: e.target.value })} /></label>
          <label>Ledare<input value={c.leaders ?? ""} onChange={(e) => set({ leaders: e.target.value })} /></label>
        </div>
        <div className="row">
          {Array.from({ length: Math.min(3, c.teamCount) }, (_, i) => (
            <label key={i}>Nivå lag {i + 1}
              <select required value={c.levels[i] ?? ""} onChange={(e) => set({ levels: Object.assign([...c.levels], { [i]: e.target.value }) })}>
                <option value="">–</option>
                {levels.map((l) => <option key={l}>{l}</option>)}
              </select>
            </label>
          ))}
        </div>
        <div className="row">
          <label>Kontaktperson<input value={c.contact ?? ""} onChange={(e) => set({ contact: e.target.value })} /></label>
          <label>E-post<input type="email" value={c.email ?? ""} onChange={(e) => set({ email: e.target.value })} /></label>
        </div>
        <label>Allergier<input value={c.allergies ?? ""} onChange={(e) => set({ allergies: e.target.value })} /></label>
        <label className="check"><input type="checkbox" checked={c.paid} onChange={(e) => set({ paid: e.target.checked })} /> Betalat</label>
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

function MailClubs({ clubs, onClose }: { clubs: CupClub[]; onClose: () => void }) {
  const [who, setWho] = useState<"alla" | "obetalt">("alla");
  const [subject, setSubject] = useState(`${CUP_NAME}`);
  const [body, setBody] = useState("Hej!\n\n\n\nHälsningar,\nLedarna i THH Team 16");
  const [status, setStatus] = useState("");
  const to = [...new Set(clubs.filter((c) => c.email && (who === "alla" || (!c.paid && !isHostClub(c)))).map((c) => c.email!))];

  const send = async () => {
    setStatus("Skickar…");
    try {
      const html = `<div style="font:15px/1.5 Arial,sans-serif;white-space:pre-wrap">${body.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]!)}</div>`;
      if (!useMockData) await sendMail(to, subject, html, false, CUP_NAME, [], config.cupMailFrom);
      setStatus(useMockData ? `Testdata – inget mejl skickat (${to.length} mottagare).` : `✓ Skickat till ${to.length} föreningar (dold kopia).`);
    } catch (e) { setStatus("Kunde inte skicka: " + (e as Error).message); }
  };

  return createPortal(
    <div className="modal" onClick={onClose}>
      <div className="modal-body form wide" onClick={(e) => e.stopPropagation()}>
        <div className="eyebrow">Mejla föreningarna</div>
        <div className="chips">
          <button className={`chip${who === "alla" ? " on" : ""}`} onClick={() => setWho("alla")}>Alla</button>
          <button className={`chip${who === "obetalt" ? " on" : ""}`} onClick={() => { setWho("obetalt"); setSubject(`${CUP_NAME} – påminnelse om betalning`); }}>Ej betalat</button>
        </div>
        <p className="muted">{to.length} mottagare som dold kopia{config.cupMailFrom && `, skickas från ${config.cupMailFrom}`}.</p>
        <label>Ämne<input value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
        <label>Meddelande<textarea rows={8} value={body} onChange={(e) => setBody(e.target.value)} /></label>
        {status && <p>{status}</p>}
        <div className="row end">
          <button className="btn" onClick={onClose}>Stäng</button>
          <button className="btn primary" onClick={send} disabled={!to.length || status === "Skickar…"}>Skicka</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
