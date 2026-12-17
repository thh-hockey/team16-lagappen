import type { Player, PlayerStats } from "../types";
import { POSITION_LABEL } from "../types";
import { SpImage } from "./SpImage";

const initials = (p: Player) => (p.firstName[0] ?? "") + (p.lastName[0] ?? "");

/** Idolkort – ett samlarkort per spelare. */
export function PlayerCard({ player, stats, onClick, compact }: { player: Player; stats?: PlayerStats; onClick?: () => void; compact?: boolean }) {
  return (
    <button className={`idol pos-${player.position}${compact ? " compact" : ""}`} onClick={onClick} type="button">
      <div className="idol-top">
        <span className="idol-num">{player.number ?? "–"}</span>
        <span className="idol-pos">{player.position}</span>
      </div>
      <div className="idol-photo">
        <SpImage src={player.photoUrl} fallback={<span className="idol-initials">{initials(player)}</span>} />
        <img className="idol-logo" src="logo.png" alt="" />
      </div>
      <div className="idol-name">
        <b>{player.firstName}</b>
        <span>{player.lastName}</span>
      </div>
      {!compact && (
        <>
          <div className="idol-tag">{player.tagline ?? POSITION_LABEL[player.position]}</div>
          <div className="idol-stats">
            <div><b>{stats?.games ?? 0}</b><span>Matcher</span></div>
            <div><b>{stats?.goals ?? 0}</b><span>Mål</span></div>
            <div><b>{stats?.assists ?? 0}</b><span>Ass</span></div>
            <div><b>{player.shoots ?? "–"}</b><span>Skjuter</span></div>
          </div>
          {!!stats?.buddyAwards && <div className="idol-badge" title="Lagets kompis">⭐ Lagets kompis ×{stats.buddyAwards}</div>}
        </>
      )}
    </button>
  );
}
