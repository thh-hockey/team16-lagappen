import { useEffect, useState } from "react";
import { data } from "../data";
import { LIST_SPECS, type ListStatus } from "../listSetup";

/** Bara för approllen Admin: visar vilka SharePoint-listor och kolumner appen saknar och skapar dem. */
export function Admin() {
  const [status, setStatus] = useState<ListStatus[] | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Ökas för att läsa om listornas status.
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    data.setupStatus()
      .then((s) => { if (live) setStatus(s); })
      .catch((e: Error) => { if (live) setMsg({ ok: false, text: e.message }); });
    return () => { live = false; };
  }, [round]);
  const check = () => setRound((r) => r + 1);

  const fix = async (name: string, exists: boolean) => {
    setBusy(name);
    setMsg(null);
    try {
      await data.setupList(name);
      setMsg({ ok: true, text: exists ? `Kolumnerna är tillagda i "${name}".` : `Listan "${name}" är skapad.` });
      check();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="admin">
      <div className="toolbar">
        <h2>Admin</h2>
        <button className="btn" onClick={() => { setStatus(null); setMsg(null); check(); }} disabled={!!busy}>Kontrollera igen</button>
      </div>
      <p className="hint">SharePoint-listor och kolumner som appen behöver. Bara du med approllen Admin ser den här sidan.</p>
      {msg && <div className={msg.ok ? "admin-ok" : "error"}>{msg.text}</div>}
      {!status ? <p className="muted">Kontrollerar listorna …</p> : (
        <div className="admin-lists">
          {LIST_SPECS.map((spec) => {
            const s = status.find((x) => x.name === spec.name);
            if (!s) return null;
            const done = s.exists && !s.missing.length;
            return (
              <article key={spec.name} className={`panel admin-list${done ? "" : " todo"}`}>
                <header>
                  <h3>{spec.name}</h3>
                  <span className={`pill ${done ? "ok" : "warn"}`}>{done ? "✓ Klar" : s.exists ? `${s.missing.length} kolumn${s.missing.length > 1 ? "er" : ""} saknas` : "Listan saknas"}</span>
                </header>
                <p>{spec.purpose}</p>
                <ul className="admin-cols">
                  {spec.columns.map((c) => {
                    const missing = s.missing.includes(c.display);
                    return <li key={c.name} className={missing ? "missing" : ""}>{missing ? "✗" : "✓"} {c.display}</li>;
                  })}
                </ul>
                {!done && (spec.create || s.exists) && (
                  <button className="btn primary" disabled={!!busy} onClick={() => fix(spec.name, s.exists)}>
                    {busy === spec.name ? "Skapar …" : s.exists ? "Lägg till kolumnerna" : "Skapa listan"}
                  </button>
                )}
                {!s.exists && !spec.create && <p className="muted">Listan kommer från Power Appen och skapas inte här.</p>}
                {spec.manual && s.exists && (
                  <p className="admin-manual">
                    För hand: {spec.manual}{" "}
                    {s.settingsUrl && <a href={s.settingsUrl} target="_blank" rel="noreferrer">Öppna listans inställningar →</a>}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
