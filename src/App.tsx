import { useEffect, useState } from "react";
import { getGraphToken, initAuth, needsLogin } from "./auth";
import { useMockData } from "./config";
import { data } from "./data";
import type { Match, Opponent, Player } from "./types";
import { Home } from "./views/Home";
import { Matches } from "./views/Matches";
import { Players } from "./views/Players";
import { Stats } from "./views/Stats";

type Tab = "hem" | "spelare" | "matcher" | "statistik";
const TABS: Tab[] = ["hem", "matcher", "spelare", "statistik"];

export default function App() {
  const [tab, setTab] = useState<Tab>(() => {
    const h = location.hash.slice(1) as Tab;
    return TABS.includes(h) ? h : "hem";
  });
  const [openId, setOpenId] = useState<string>();
  const [players, setPlayers] = useState<Player[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [opponents, setOpponents] = useState<Opponent[]>([]);
  const [error, setError] = useState("");
  const [inTeams, setInTeams] = useState(false);
  const [login, setLogin] = useState(false);

  const load = async () => {
    try {
      setError("");
      const [ps, ms, os] = await Promise.all([data.listPlayers(), data.listMatches(), data.listOpponents()]);
      setPlayers(ps);
      setMatches(ms);
      setOpponents(os);
    } catch (e) {
      setError((e as Error).message);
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

  const signIn = async () => {
    try {
      await getGraphToken();
      setLogin(false);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => { location.hash = tab; }, [tab]);

  const go = (t: Tab) => { setOpenId(undefined); setTab(t); };

  const saveMatch = async (m: Match) => {
    const saved = await data.saveMatch(m);
    // Id:t kan ändras när motståndare eller datum ändras – ersätt på det gamla id:t.
    setMatches((ms) => [...ms.filter((x) => x.id !== m.id && x.id !== saved.id), saved]);
    return saved;
  };

  return (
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
          <button className={tab === "statistik" ? "on" : ""} onClick={() => go("statistik")}>Statistik</button>
        </nav>
        {useMockData && <span className="pill warn" title="Ingen koppling till SharePoint – VITE_CLIENT_ID saknas">Testdata</span>}
      </header>
      <main>
        {error && <div className="error">{error}</div>}
        {login ? (
          <div className="login">
            <p>Logga in med ditt konto i föreningen för att se spelare och matcher.</p>
            <button className="btn primary" onClick={signIn}>Logga in</button>
          </div>
        ) : (
          <>
        {tab === "hem" && <Home players={players} matches={matches} onOpenMatch={(m) => { setOpenId(m.id); setTab("matcher"); }} />}
        {tab === "spelare" && <Players players={players} />}
        {tab === "statistik" && <Stats players={players} matches={matches} />}
        {tab === "matcher" && <Matches key={openId ?? ""} matches={matches} players={players} opponents={opponents} onSave={saveMatch} openId={openId} />}
          </>
        )}
      </main>
    </div>
  );
}
