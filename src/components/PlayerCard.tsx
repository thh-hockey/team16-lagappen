import { round1 } from "../format";
import { useState } from "react";
import { usePerms } from "../roles";
import { CONTRACT_VERSION, contractSigned } from "../contract";
import type { Player } from "../types";
import { POSITION_LABEL } from "../types";
import { SpImage } from "./SpImage";

const initials = (p: Player) => (p.firstName[0] ?? "") + (p.lastName[0] ?? "");
const fmtDate = (d?: string) => (d ? new Date(`${d}T12:00`).toLocaleDateString("sv-SE", { day: "numeric", month: "short", year: "numeric" }) : "–");
/** "4 apr" – året är detsamma för hela laget. */
const dayMonth = (d?: string) => (d ? new Date(`${d}T12:00`).toLocaleDateString("sv-SE", { day: "numeric", month: "short" }).replace(".", "") : "–");
const today = () => new Date().toLocaleDateString("sv-SE");
const isBirthday = (d?: string) => !!d && d.slice(5) === today().slice(5);

/** Idolkort – ett samlarkort per spelare. Stora kortet vänds vid klick och visar mer på baksidan. */
export function PlayerCard({ player, onClick, compact, onEdit }: { player: Player; onClick?: () => void; compact?: boolean; onEdit?: (tab: "uppgifter" | "kontrakt") => void }) {
  const [flipped, setFlipped] = useState(false);
  const perms = usePerms();

  if (compact) {
    return (
      <button className={`idol pos-${player.position} compact`} onClick={onClick} type="button">
        <Top player={player} />
        <Photo player={player} />
        <Name player={player} />
        {perms.levels && <span className="idol-lvl" title="Snittnivå (skridskor, teknik, skott, spelförståelse)">
          <b>{round1(player.level)}</b>
          <small>Nivå</small>
        </span>}
      </button>
    );
  }

  const toggle = () => setFlipped((f) => !f);
  return (
    <div
      className={`flip${flipped ? " flipped" : ""}`}
      role="button"
      tabIndex={0}
      aria-pressed={flipped}
      aria-label={`${player.firstName} ${player.lastName} – vänd kortet`}
      onClick={toggle}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } }}
    >
      <div className="flip-inner">
        <Front player={player} />
        <Back player={player} onEdit={onEdit} />
      </div>
    </div>
  );
}

function Top({ player }: { player: Player }) {
  return (
    <div className="idol-top">
      <span className="idol-num">{player.number ?? "–"}</span>
      <span className="idol-pos">{player.position}</span>
    </div>
  );
}

function Photo({ player }: { player: Player }) {
  return (
    <div className="idol-photo">
      <SpImage src={player.photoUrl} fallback={<span className="idol-initials">{initials(player)}</span>} />
      <img className="idol-logo" src="logo.png" alt="" />
    </div>
  );
}

function Name({ player }: { player: Player }) {
  return (
    <div className="idol-name">
      <b>{player.firstName}</b>
      <span>{player.lastName}</span>
    </div>
  );
}

function Front({ player }: { player: Player }) {
  const perms = usePerms();
  return (
    <div className={`idol idol-front pos-${player.position}`} aria-hidden={false}>
      <Top player={player} />
      <Photo player={player} />
      <Name player={player} />
      <div className="idol-tag">{player.tagline ?? POSITION_LABEL[player.position]}</div>
      <div className="idol-stats" style={{ "--n": perms.levels ? 4 : 3 } as React.CSSProperties}>
        {perms.private ? (
          <>
            <div><b>{player.gameCount ?? 0}</b><span>Matcher</span></div>
            <div><b>{player.callupCount ?? 0}</b><span>Kallad</span></div>
          </>
        ) : (
          <>
            <div><b>{player.number ?? "–"}</b><span>Nummer</span></div>
            <div><b>{player.position}</b><span>Position</span></div>
          </>
        )}
        {perms.levels && <div><b>{round1(player.level)}</b><span>Nivå</span></div>}
        <div><b>{dayMonth(player.birthday)}</b><span>Född</span></div>
      </div>
      {isBirthday(player.birthday) && <div className="idol-badge">🎂 Fyller år idag!</div>}
    </div>
  );
}

const LEVELS: [keyof NonNullable<Player["levels"]>, string][] = [
  ["skating", "Skridskor"],
  ["technique", "Teknik"],
  ["shooting", "Skott"],
  ["gameSense", "Spelförståelse"],
];

function Back({ player, onEdit }: { player: Player; onEdit?: (tab: "uppgifter" | "kontrakt") => void }) {
  const perms = usePerms();
  const c = player.contract ?? {};
  const ok = contractSigned(player);
  const levels = player.levels ?? {};
  const max = Math.max(5, ...LEVELS.map(([k]) => levels[k] ?? 0));
  return (
    <div className={`idol idol-back pos-${player.position}`}>
      <header className="back-head">
        <span className="back-num">{player.number ?? "–"}</span>
        <div>
          <b>{player.firstName} {player.lastName}</b>
          <span>{POSITION_LABEL[player.position]}{player.line ? ` · ${player.line}` : ""}</span>
        </div>
        {perms.edit && onEdit && (
          <button type="button" className="back-edit" onClick={(e) => { e.stopPropagation(); onEdit("uppgifter"); }}>Ändra</button>
        )}
      </header>

      <div className="back-body">
        {perms.levels && <section className="levels">
          <h4>Nivå <em>{round1(player.level)}</em></h4>
          {LEVELS.map(([k, label]) => (
            <div key={k} className="bar">
              <span>{label}</span>
              <meter min={0} max={max} value={levels[k] ?? 0} />
              <b>{levels[k] ?? "–"}</b>
            </div>
          ))}
        </section>}

        {perms.private && <section>
          <h4>Kontrakt</h4>
          <p className={`status ${ok ? "ok" : "no"}`}>
            {ok ? "✓ Signerat" : c.signed ? `✗ Gammal version (${c.version ?? "?"})` : "✗ Ej signerat"}
            {ok && c.signedDate && ` ${fmtDate(c.signedDate)}`}
          </p>
          {ok && c.signedBy && <p>Av: {c.signedBy}</p>}
          {ok && c.reviewedWith && <p>Genomgånget med: {c.reviewedWith}</p>}
          {!ok && c.sentDate && <p>Skickat {fmtDate(c.sentDate)}{c.sentTo ? ` till ${c.sentTo}` : ""}</p>}
          {perms.edit && onEdit && (
            <button type="button" className="back-contract" onClick={(e) => { e.stopPropagation(); onEdit("kontrakt"); }}>
              {ok ? "Visa kontraktet" : `Signera kontrakt ${CONTRACT_VERSION}`} →
            </button>
          )}
        </section>}

        <section className="facts">
          <div><span>Födelsedag</span><b>{fmtDate(player.birthday)}{isBirthday(player.birthday) ? " 🎂" : ""}</b></div>
          <div><span>Position</span><b>{POSITION_LABEL[player.position]}</b></div>
          {perms.private && <div><span>Tröja utlämnad</span><b className={player.jerseyHandedOut ? "ok" : "no"}>{player.jerseyHandedOut ? "Ja" : "Nej"}</b></div>}
          {perms.private && <div><span>Matcher / kallelser</span><b>{player.gameCount ?? 0} / {player.callupCount ?? 0}</b></div>}
        </section>

        {perms.private && player.guardianEmails.length > 0 && (
          <section>
            <h4>Vårdnadshavare</h4>
            {player.guardianEmails.map((e) => (
              <a key={e} href={`mailto:${e}`} onClick={(ev) => ev.stopPropagation()}>{e}</a>
            ))}
          </section>
        )}
      </div>
      <img className="back-logo" src="logo.png" alt="" />
    </div>
  );
}
