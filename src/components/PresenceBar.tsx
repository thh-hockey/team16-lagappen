import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { data } from "../data";
import { ListMissingError } from "../data/source";
import type { Presence } from "../types";

/** Räknas som "inne nu" om appen hört av sig inom så här lång tid. */
const ACTIVE_MS = 3 * 60 * 1000;
const BEAT_MS = 60 * 1000;
const SHOWN = 4;

const initials = (p: Presence) =>
  (p.name || p.email).split(/[\s.@]+/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join("");
const COLORS = ["#c8102e", "#1f5fbf", "#2e8b57", "#8a4fbf", "#c76b12", "#0f7c8c", "#b0306a", "#5c6b7a"];
const colorOf = (s: string) => COLORS[[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORS.length];
const label = (p: Presence) => `${p.name || p.email}${p.me ? " (du)" : ""}${p.name && p.email ? ` – ${p.email}` : ""}`;

function Avatar({ p, size }: { p: Presence; size: number }) {
  const [photo, setPhoto] = useState<string>();
  useEffect(() => {
    let alive = true;
    data.userPhoto(p.id).then((u) => alive && setPhoto(u));
    return () => { alive = false; };
  }, [p.id]);
  return (
    <span className="avatar" style={{ width: size, height: size, background: photo ? "#000" : colorOf(p.id), fontSize: size * 0.38 }}>
      {photo ? <img src={photo} alt="" /> : initials(p)}
      <i className="avatar-dot" aria-hidden="true" />
    </span>
  );
}

/**
 * Vilka ledare som har appen öppen just nu – runda profilbilder som i Microsoft 365. Håll över en bild för namn
 * och e-post, klicka för hela listan. Varje öppen app uppdaterar sin rad i listan "Närvaro" en gång i minuten.
 * Finns inte listan visas ingenting.
 */
export function PresenceBar() {
  const [people, setPeople] = useState<Presence[]>([]);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const open = !!pos;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        await data.heartbeat();
        const ps = await data.listPresence();
        if (!stopped) { setPeople(ps); setNow(Date.now()); }
      } catch (e) {
        if (e instanceof ListMissingError) stopped = true; // listan finns inte – visa inget
      }
    };
    tick();
    const timer = setInterval(tick, BEAT_MS);
    const onVisible = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => { stopped = true; clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e.type === "pointerdown" && (e.target as Element).closest?.(".presence-pop, .presence")) return;
      setPos(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);

  const active = people
    .filter((p) => now - new Date(p.lastSeen).getTime() < ACTIVE_MS)
    .sort((a, b) => Number(!!a.me) - Number(!!b.me) || (a.name || a.email).localeCompare(b.name || b.email, "sv"));
  if (!active.length) return null;

  const others = active.filter((p) => !p.me).length;
  const title = others ? `${active.length} i appen just nu` : "Bara du i appen just nu";

  return (
    <>
      <button className="presence" onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setPos((p) => (p ? null : { top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) }));
      }} aria-expanded={open} aria-label={title}>
        {active.slice(0, SHOWN).map((p) => (
          <span key={p.id} className="presence-item" data-tip={label(p)}>
            <Avatar p={p} size={30} />
          </span>
        ))}
        {active.length > SHOWN && <span className="avatar more" data-tip={active.slice(SHOWN).map(label).join("\n")}>+{active.length - SHOWN}</span>}
      </button>
      {pos && createPortal(
        <div className="presence-pop" role="dialog" aria-label={title}
          style={pos}>
          <div className="eyebrow">{title}</div>
          <ul>
            {active.map((p) => (
              <li key={p.id}>
                <Avatar p={p} size={36} />
                <span><b>{p.name || p.email}{p.me && <small> (du)</small>}</b>{p.name && <a href={`mailto:${p.email}`}>{p.email}</a>}</span>
              </li>
            ))}
          </ul>
        </div>,
        document.body,
      )}
    </>
  );
}
