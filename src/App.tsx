import { useEffect, useMemo, useState } from "react";
import { initAuth, isPopupBlocked, isUserCancelled, LoginRequiredError, needsLogin, signIn as startSignIn, standaloneUrl, tokenRoles } from "./auth";
import { useMockData } from "./config";
import { data } from "./data";
import { adminFromClaims, PermsContext, permsFor, redact, ROLE_LABEL, roleFromClaims, type Role } from "./roles";
import type { Match, Opponent, OtherCup, Player } from "./types";
import { cupMatch } from "./otherCups";
import { PresenceBar } from "./components/PresenceBar";
import { ProfileMenu } from "./components/ProfileMenu";
import { Admin } from "./views/Admin";
import { Cup, type CupView } from "./views/Cup";
import { Home } from "./views/Home";
import { Matches } from "./views/Matches";
import { Players } from "./views/Players";
import { Stats } from "./views/Stats";

type Tab = "hem" | "spelare" | "matcher" | "statistik" | "cup" | "admin";
const TABS: Tab[] = ["hem", "matcher", "spelare", "statistik", "cup", "admin"];

export default function App() {
  const [tab, setTab] = useState<Tab>(() => {
    const h = location.hash.slice(1) as Tab;
    return TABS.includes(h) ? h : "hem";
  });
  const [openId, setOpenId] = useState<string>();
  const [cupView, setCupView] = useState<CupView>("var");
  // Rollen kommer från approllerna i inloggningen. Med testdata kan man välja roll för att prova.
  const [role, setRole] = useState<Role>(() => (useMockData ? (localStorage.getItem("thh-roll") as Role | null) ?? "isledare" : "foralder"));
  const [admin, setAdmin] = useState(() => useMockData && localStorage.getItem("thh-admin") === "1");
  const perms = useMemo(() => permsFor(role, admin), [role, admin]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [opponents, setOpponents] = useState<Opponent[]>([]);
  const [error, setError] = useState("");
  const [inTeams, setInTeams] = useState(false);
  const [login, setLogin] = useState(false);
  // Inbäddad i SharePoint: popupen för inloggningen stoppades – erbjud att öppna appen i ett eget fönster.
  const [popupBlocked, setPopupBlocked] = useState(false);

  const load = async () => {
    try {
      setError("");
      if (!useMockData) { setRole(roleFromClaims(tokenRoles())); setAdmin(adminFromClaims(tokenRoles())); }
      const [ps, ms, os] = await Promise.all([data.listPlayers(), data.listMatches(), data.listOpponents()]);
      setPlayers(ps);
      setMatches(ms);
      setOpponents(os);
    } catch (e) {
      if (e instanceof LoginRequiredError) setLogin(true);
      else setError((e as Error).message);
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const a = await initAuth();
        setInTeams(a.inTeams);
        if (needsLogin()) setLogin(true);
        else await load();
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, []);

  // Microsofts inloggning i samma fönster (i SharePoint: ett popupfönster) – appen laddas om inloggad.
  // Med en befintlig Entra-session behövs inget lösenord.
  const signIn = () => {
    setError("");
    setPopupBlocked(false);
    startSignIn().catch((e: Error) => {
      if (isUserCancelled(e)) return;
      if (isPopupBlocked(e)) setPopupBlocked(true);
      else setError(e.message);
    });
  };

  useEffect(() => { location.hash = tab; }, [tab]);

  const shown = useMemo(() => redact(players, perms), [players, perms]);
  const visibleTab: Tab = ((tab === "statistik" || tab === "cup") && !perms.private) || (tab === "admin" && !perms.admin) ? "hem" : tab;
  const pickRole = (r: Role) => { localStorage.setItem("thh-roll", r); setRole(r); };

  const go = (t: Tab) => { setOpenId(undefined); setTab(t); };

  const saveMatch = async (m: Match) => {
    const saved = await data.saveMatch(m);
    // Id:t kan ändras när motståndare eller datum ändras – ersätt på det gamla id:t.
    setMatches((ms) => [...ms.filter((x) => x.id !== m.id && x.id !== saved.id), saved]);
    return saved;
  };

  /** Uttagningen till en annan cup: öppna cupens match (typ Cup), eller skapa den. */
  const takeOutCup = async (c: OtherCup) => {
    const m = cupMatch(c, matches) ?? await saveMatch({ id: `new-${c.id}`, title: c.name.trim(), kind: "Cup", date: new Date(`${c.start}T09:00`).toISOString(), venue: c.place });
    setOpenId(m.id);
    setTab("matcher");
  };

  return (
    <PermsContext.Provider value={perms}>
    <div className={`shell${inTeams ? " in-teams" : ""}`}>
      <header className="top">
        <button className="brand" onClick={() => go("hem")} title="Till startsidan">
          <img src="logo.png" alt="" />
          <span>THH<b>Team 16</b></span>
        </button>
        <nav>
          <button className={tab === "hem" ? "on" : ""} onClick={() => go("hem")}>Hem</button>
          <button className={tab === "matcher" ? "on" : ""} onClick={() => go("matcher")}>Matcher</button>
          <button className={tab === "spelare" ? "on" : ""} onClick={() => go("spelare")}>Spelare</button>
          {perms.private && <button className={tab === "statistik" ? "on" : ""} onClick={() => go("statistik")}>Statistik</button>}
          {perms.private && <button className={tab === "cup" ? "on" : ""} onClick={() => go("cup")}>Cup</button>}
          {perms.admin && <button className={tab === "admin" ? "on" : ""} onClick={() => go("admin")} title="Bara för approllen Admin">Admin</button>}
        </nav>
        {perms.private && !login && players.length > 0 && <PresenceBar />}
        {useMockData ? (
          <label className="role-pill" title="Bara med testdata: prova hur appen ser ut för olika roller">
            Roll{" "}
            <select value={role} onChange={(e) => pickRole(e.target.value as Role)}>
              {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
            <input type="checkbox" checked={admin} title="Admin" onChange={(e) => { localStorage.setItem("thh-admin", e.target.checked ? "1" : ""); setAdmin(e.target.checked); }} /> Admin
          </label>
        ) : !login && players.length > 0 && <span className="role-pill" title="Rollen styrs av approllerna i Entra">{ROLE_LABEL[role]}</span>}
        {useMockData && <span className="pill warn" title="Ingen koppling till SharePoint – VITE_CLIENT_ID saknas">Testdata</span>}
        {!login && players.length > 0 && <ProfileMenu />}
      </header>
      <main>
        {error && <div className="error">{error}</div>}
        {login ? (
          <div className="login">
            <p>Logga in med ditt konto i föreningen för att se spelare och matcher.</p>
            <button className="btn primary" onClick={signIn}>Logga in</button>
            {popupBlocked && (
              <p>
                Inloggningsfönstret kunde inte öppnas här.{" "}
                <a href={standaloneUrl()} target="_blank" rel="noopener">Öppna appen i ett eget fönster</a>
              </p>
            )}
          </div>
        ) : (
          <>
        {visibleTab === "hem" && <Home players={shown} matches={matches} onOpenMatch={(m) => { setOpenId(m.id); setTab("matcher"); }} onOpenCups={() => { setCupView("andra"); go("cup"); }} />}
        {visibleTab === "spelare" && <Players players={shown} onChanged={load} />}
        {visibleTab === "cup" && <Cup view={cupView} onView={setCupView} matches={matches} onTakeOut={takeOutCup} />}
        {visibleTab === "admin" && <Admin />}
        {visibleTab === "statistik" && <Stats players={shown} matches={matches} />}
        {visibleTab === "matcher" && <Matches key={openId ?? ""} matches={matches} players={shown} opponents={opponents} onSave={saveMatch} openId={openId} />}
          </>
        )}
      </main>
    </div>
    </PermsContext.Provider>
  );
}
