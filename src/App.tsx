import { useEffect, useState } from "react";
import { initAuth } from "./auth";
import { useMockData } from "./config";
import { data } from "./data";
import type { Match, Player } from "./types";
import { Matches } from "./views/Matches";
import { Players } from "./views/Players";

type Tab = "spelare" | "matcher";

export default function App() {
  const [tab, setTab] = useState<Tab>(() => (location.hash.slice(1) as Tab) || "matcher");
  const [players, setPlayers] = useState<Player[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [error, setError] = useState("");
  const [inTeams, setInTeams] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const a = await initAuth();
        setInTeams(a.inTeams);
        const [ps, ms] = await Promise.all([data.listPlayers(), data.listMatches()]);
        setPlayers(ps);
        setMatches(ms);
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, []);

  useEffect(() => { location.hash = tab; }, [tab]);

  const saveMatch = async (m: Match) => {
    const saved = await data.saveMatch(m);
    setMatches((ms) => (ms.some((x) => x.id === saved.id) ? ms.map((x) => (x.id === saved.id ? saved : x)) : [...ms, saved]));
    return saved;
  };

  return (
    <div className={`shell${inTeams ? " in-teams" : ""}`}>
      <header className="top">
        <img src="logo.png" alt="" />
        <div className="brand">
          <b>THH Team 16</b>
          <span>Lagappen</span>
        </div>
        <nav>
          <button className={tab === "matcher" ? "on" : ""} onClick={() => setTab("matcher")}>🏒 Matcher</button>
          <button className={tab === "spelare" ? "on" : ""} onClick={() => setTab("spelare")}>⭐ Spelare</button>
        </nav>
        {useMockData && <span className="pill warn" title="Ingen koppling till SharePoint – VITE_CLIENT_ID saknas">Testdata</span>}
      </header>
      <main>
        {error && <div className="error">{error}</div>}
        {tab === "spelare" && <Players players={players} />}
        {tab === "matcher" && <Matches matches={matches} players={players} onSave={saveMatch} />}
      </main>
    </div>
  );
}
