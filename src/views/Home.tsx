import { useEffect, useMemo, useState } from "react";
import { data } from "../data";
import type { Callup, Match, OtherCup, Player } from "../types";
import { cupReminders } from "../otherCups";
import { isEvent } from "../types";
import { usePerms } from "../roles";
import { contractSigned } from "../contract";

/** A-lagets schema – public/a-lag.json, hämtas från swehockey vid bygget (scripts/a-lag.mjs). */
interface ALagGame { date: string; home: boolean; opponent: string; venue?: string; series?: string; score?: [number, number] }
interface ALag { updated: string; team: string; table?: { pos: number; of: number; games: number; points: number }; games: ALagGame[]; source: string }

const TICKETS = "https://biljetter.thhbiljett.se/";
const DAY = 86_400_000;
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** Hela dagar från idag till datumet (0 = idag). */
const daysUntil = (d: Date, today: Date) => Math.round((midnight(d).getTime() - today.getTime()) / DAY);
const inDays = (n: number) => (n === 0 ? "Idag" : n === 1 ? "Imorgon" : `Om ${n} dagar`);
const dayMonth = (d: Date) => d.toLocaleDateString("sv-SE", { day: "numeric", month: "short" });
const weekday = (d: Date) => d.toLocaleDateString("sv-SE", { weekday: "long" });
const time = (iso: string) => iso.slice(11, 16);
const seasonStart = (d: Date) => new Date(d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1, 7, 1);

export function Home({ players, matches, onOpenMatch, onOpenCups }: {
  players: Player[]; matches: Match[]; onOpenMatch: (m: Match) => void; onOpenCups: () => void;
}) {
  const perms = usePerms();
  const [today] = useState(() => midnight(new Date()));
  const [aLag, setALag] = useState<ALag | null>(null);
  const [allCallups, setAllCallups] = useState<Callup[] | null>(null);
  const [cups, setCups] = useState<OtherCup[]>([]);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}a-lag.json`, { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then(setALag, () => setALag(null));
    data.listAllCallups().then(setAllCallups, () => setAllCallups([]));
  }, []);
  // Andra cuper visas bara för ledare. Finns inte listan än syns ingen ruta.
  useEffect(() => {
    if (perms.private) data.listCups().then(setCups, () => setCups([]));
  }, [perms.private]);
  const reminders = useMemo(() => cupReminders(cups).slice(0, 5), [cups]);

  const active = useMemo(() => players.filter((p) => p.active), [players]);
  const upcoming = useMemo(
    () => matches.filter((m) => new Date(m.date) >= today).sort((a, b) => a.date.localeCompare(b.date)),
    [matches, today],
  );
  const next = upcoming[0];

  const birthdays = useMemo(() => active
    .filter((p) => /^\d{4}-\d{2}-\d{2}/.test(p.birthday ?? ""))
    .map((p) => {
      const [y, m, d] = p.birthday!.slice(0, 10).split("-").map(Number);
      let date = new Date(today.getFullYear(), m - 1, d);
      if (date < today) date = new Date(today.getFullYear() + 1, m - 1, d);
      return { p, date, days: daysUntil(date, today), age: date.getFullYear() - y };
    })
    .filter((b) => b.days <= 45)
    .sort((a, b) => a.days - b.days), [active, today]);

  // Kallelser denna säsong (bara passerade matcher) – vem har fått minst chans?
  const fewest = useMemo(() => {
    if (!allCallups?.length) return [];
    const from = seasonStart(today);
    const byId = new Map(matches.map((m) => [m.id, m]));
    const count = new Map<string, number>();
    for (const c of allCallups) {
      const m = byId.get(c.matchId);
      if (!m || new Date(m.date) < from || new Date(m.date) >= today) continue;
      count.set(c.playerId, (count.get(c.playerId) ?? 0) + 1);
    }
    if (!count.size) return [];
    return active.map((p) => ({ p, n: count.get(p.id) ?? 0 })).sort((a, b) => a.n - b.n || a.p.firstName.localeCompare(b.p.firstName, "sv")).slice(0, 4);
  }, [allCallups, matches, active, today]);

  const unsigned = active.filter((p) => p.contract && !contractSigned(p));
  const noJersey = active.filter((p) => p.jerseyHandedOut === false);

  return (
    <section className="home">
      <div className="home-grid">
        <NextMatch match={next} today={today} onOpen={onOpenMatch} />

        <article className="panel">
          <div className="eyebrow">Kommande</div>
          <h3>Matcher & poolspel</h3>
          {upcoming.length > 1 ? (
            <ul className="home-list">
              {upcoming.slice(1, 6).map((m) => {
                const d = new Date(m.date);
                return (
                  <li key={m.id}>
                    <button className="home-row" onClick={() => onOpenMatch(m)}>
                      <span className="home-date"><b>{d.getDate()}</b><small>{d.toLocaleDateString("sv-SE", { month: "short" })}</small></span>
                      <span className="home-what"><b>{m.title}</b><small>{m.kind}{m.venue && ` · ${m.venue}`}</small></span>
                      <span className="home-when">{inDays(daysUntil(d, today))}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="hint">Inga fler inlagda matcher.</p>
          )}
        </article>

        <article className="panel">
          <div className="eyebrow">Grattis</div>
          <h3>Fyller år snart</h3>
          {birthdays.length ? (
            <ul className="home-list">
              {birthdays.map(({ p, date, days, age }) => (
                <li key={p.id} className={`home-row static${days === 0 ? " today" : ""}`}>
                  <span className="home-date"><b>{date.getDate()}</b><small>{date.toLocaleDateString("sv-SE", { month: "short" })}</small></span>
                  <span className="home-what"><b>{p.firstName} {p.lastName}</b><small>Fyller {age} år{p.number != null && ` · #${p.number}`}</small></span>
                  <span className="home-when">{days === 0 ? "Idag!" : inDays(days)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hint">Ingen fyller år de närmaste sex veckorna.</p>
          )}
        </article>

        <ALagPanel aLag={aLag} today={today} />

        {perms.private && reminders.length > 0 && (
          <article className="panel">
            <div className="eyebrow">Andra cuper</div>
            <h3>Att göra</h3>
            <ul className="home-list">
              {reminders.map(({ cup, text, urgent }) => {
                const day = cup.status === "Intresse" ? cup.deadline : cup.start;
                const d = day ? new Date(`${day}T12:00`) : undefined;
                return (
                  <li key={cup.id}>
                    <button className={`home-row${urgent ? " today" : ""}`} onClick={onOpenCups}>
                      <span className="home-date"><b>{d ? d.getDate() : "?"}</b><small>{d?.toLocaleDateString("sv-SE", { month: "short" })}</small></span>
                      <span className="home-what"><b>{cup.name}</b><small>{cup.status}{cup.place && ` · ${cup.place}`}</small></span>
                      <span className="home-when">{text}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </article>
        )}

        {perms.private && (unsigned.length > 0 || noJersey.length > 0 || fewest.length > 0) && (
          <article className="panel">
            <div className="eyebrow">Att hålla koll på</div>
            <h3>Status i laget</h3>
            <dl className="home-status">
              {unsigned.length > 0 && (
                <div>
                  <dt><b className="no">{unsigned.length}</b> kontrakt ej signerade</dt>
                  <dd>{unsigned.map((p) => p.firstName).join(", ")}</dd>
                </div>
              )}
              {noJersey.length > 0 && (
                <div>
                  <dt><b className="no">{noJersey.length}</b> har inte fått tröja</dt>
                  <dd>{noJersey.map((p) => p.firstName).join(", ")}</dd>
                </div>
              )}
              {fewest.length > 0 && (
                <div>
                  <dt>Färst kallelser i säsong</dt>
                  <dd>{fewest.map(({ p, n }) => `${p.firstName} ${n}`).join(" · ")}</dd>
                </div>
              )}
            </dl>
          </article>
        )}
      </div>
    </section>
  );
}

function NextMatch({ match, today, onOpen }: { match?: Match; today: Date; onOpen: (m: Match) => void }) {
  const perms = usePerms();
  const [callups, setCallups] = useState<{ id: string; list: Callup[] } | null>(null);
  useEffect(() => {
    if (!match) return;
    let live = true;
    data.listCallups(match.id).then((list) => live && setCallups({ id: match.id, list }), () => {});
    return () => { live = false; };
  }, [match]);

  if (!match) {
    return (
      <article className="panel hero">
        <div className="eyebrow">Nästa match</div>
        <h2>Ingen match inlagd</h2>
        <p className="hint">Lägg in nästa poolspel eller match under Matcher.</p>
      </article>
    );
  }
  const d = new Date(match.date);
  const days = daysUntil(d, today);
  const list = callups?.id === match.id ? callups.list : null;
  const n = (s: Callup["status"]) => list?.filter((c) => c.status === s).length ?? 0;
  const teams = list ? new Set(list.map((c) => c.team).filter(Boolean)).size : 0;

  return (
    <article className="panel hero">
      <div className="hero-count"><b>{days === 0 ? "Idag" : days}</b>{days > 0 && <small>{days === 1 ? "dag kvar" : "dagar kvar"}</small>}</div>
      <div className="eyebrow">Nästa match · {match.kind}</div>
      <h2>{match.title}</h2>
      <p className="hero-when">
        {weekday(d)} {dayMonth(d)}
        {match.meetTime && ` · samling ${match.meetTime}`}
        {match.venue && ` · ${match.venue}`}
      </p>
      {list && (list.length ? (
        <div className="hero-stats">
          <span><b>{list.length}</b>kallade</span>
          <span><b className="ok">{n("Kommer") + n("Reserv")}</b>kommer</span>
          <span><b>{n("Kallad")}</b>ej svarat</span>
          <span><b className="no">{n("Kan inte")}</b>tackat nej</span>
          {isEvent(match.kind) && teams > 1 && <span><b>{teams}</b>lag</span>}
        </div>
      ) : (
        <p className="hint">Inget lag uttaget än.</p>
      ))}
      {match.notes && <p className="hero-notes">{match.notes}</p>}
      <button className="btn primary" onClick={() => onOpen(match)}>{list?.length || !perms.edit ? "Visa laget →" : "Ta ut lag →"}</button>
    </article>
  );
}

function ALagPanel({ aLag, today }: { aLag: ALag | null; today: Date }) {
  if (!aLag?.games?.length) return null;
  const future = aLag.games.filter((g) => !g.score && new Date(g.date) >= today);
  const home = future.find((g) => g.home);
  const nextGame = future[0];
  const last = [...aLag.games].reverse().find((g) => g.score);
  const updated = new Date(aLag.updated);
  return (
    <article className="panel alag">
      <div className="eyebrow">A-laget · Hockeyettan</div>
      <h3>Nästa hemmamatch</h3>
      {home ? (
        <div className="alag-home">
          <div className="alag-vs"><span>{aLag.team}</span><i>vs</i><span>{home.opponent}</span></div>
          <p className="hero-when">
            {weekday(new Date(home.date))} {dayMonth(new Date(home.date))} · {time(home.date)}{home.venue && ` · ${home.venue}`}
            <b className="alag-in">{inDays(daysUntil(new Date(home.date), today))}</b>
          </p>
          <a className="btn primary" href={TICKETS} target="_blank" rel="noreferrer">Köp biljett →</a>
        </div>
      ) : (
        <p className="hint">Inga fler hemmamatcher i schemat.</p>
      )}
      <dl className="home-status">
        {nextGame && nextGame !== home && (
          <div>
            <dt>Dessförinnan</dt>
            <dd>{daysUntil(new Date(nextGame.date), today) === 0 ? "Idag" : dayMonth(new Date(nextGame.date))} {time(nextGame.date)} borta mot {nextGame.opponent}</dd>
          </div>
        )}
        {last?.score && (
          <div>
            <dt>Senast</dt>
            <dd>
              <b className={last.score[0] > last.score[1] ? "ok" : last.score[0] < last.score[1] ? "no" : ""}>{last.score[0]}–{last.score[1]}</b>
              {" "}{last.home ? "hemma" : "borta"} mot {last.opponent}
            </dd>
          </div>
        )}
        {aLag.table && (
          <div>
            <dt>Tabellen</dt>
            <dd>Plats <b>{aLag.table.pos}</b> av {aLag.table.of} · {aLag.table.points} poäng på {aLag.table.games} matcher</dd>
          </div>
        )}
      </dl>
      <p className="alag-src">
        Källa <a href={aLag.source} target="_blank" rel="noreferrer">stats.swehockey.se</a>, uppdaterad {dayMonth(updated)}
      </p>
    </article>
  );
}
