import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { currentUser, currentUserId, isInTeams, signOut } from "../auth";
import { useMockData } from "../config";
import { data } from "../data";
import { ROLE_LABEL, usePerms } from "../roles";

const initials = (s: string) => s.split(/[\s.@]+/).filter(Boolean).slice(0, 2).map((x) => x[0]!.toUpperCase()).join("");

/** Den inloggades profilbild uppe till höger. Klick: namn, e-post, roll och "Logga ut". */
export function ProfileMenu() {
  const perms = usePerms();
  const me = currentUser() ?? (useMockData ? { name: "Testledare", email: "testledare@example.com" } : null);
  const id = currentUserId();
  const [photo, setPhoto] = useState<string>();
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id || useMockData) return;
    let alive = true;
    data.userPhoto(id).then((u) => alive && setPhoto(u), () => {});
    return () => { alive = false; };
  }, [id]);

  useEffect(() => {
    if (!pos) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e.type === "pointerdown" && (e.target as Element).closest?.(".profile-pop, .profile")) return;
      setPos(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [pos]);

  if (!me) return null;
  const teams = isInTeams();

  const logout = async () => {
    if (useMockData) { alert("Testdata – ingen inloggning att logga ut från."); return; }
    setBusy(true);
    try { await signOut(); } catch { setBusy(false); }
  };

  return (
    <>
      <button className="profile" aria-label={`${me.name} – konto`} aria-expanded={!!pos} title={me.name} onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        // Rutan under bilden, högerkant mot bildens högerkant – men alltid inom skärmen.
        const w = Math.min(320, window.innerWidth - 16);
        setPos((p) => (p ? null : { top: r.bottom + 8, left: Math.min(Math.max(8, r.right - w), window.innerWidth - w - 8) }));
      }}>
        <span className="avatar" style={{ width: 32, height: 32, fontSize: 12, background: photo ? "#000" : "var(--red)" }}>
          {photo ? <img src={photo} alt="" /> : initials(me.name || me.email)}
        </span>
      </button>
      {pos && createPortal(
        <div className="profile-pop presence-pop" role="dialog" aria-label="Konto" style={pos}>
          <div className="profile-who">
            <span className="avatar" style={{ width: 44, height: 44, fontSize: 16, background: photo ? "#000" : "var(--red)" }}>
              {photo ? <img src={photo} alt="" /> : initials(me.name || me.email)}
            </span>
            <span><b>{me.name}</b><small>{me.email}</small><em>{ROLE_LABEL[perms.role]}{perms.admin ? " · Admin" : ""}</em></span>
          </div>
          {teams ? (
            <p className="muted">Du är inloggad via Teams. Logga ut ur Teams för att byta konto.</p>
          ) : <>
            <button className="btn primary profile-logout" onClick={logout} disabled={busy}>{busy ? "Loggar ut…" : "Logga ut"}</button>
            <p className="muted">Loggar ut dig från Microsoft i den här webbläsaren – bra på en delad dator eller telefon.</p>
          </>}
        </div>,
        document.body,
      )}
    </>
  );
}
