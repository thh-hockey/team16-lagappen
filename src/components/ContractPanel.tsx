import { useState } from "react";
import { currentUser } from "../auth";
import { config, useMockData } from "../config";
import { CONTRACT_HTML, CONTRACT_TITLE, CONTRACT_VERSION, contractMail } from "../contract";
import { data } from "../data";
import { sendMail } from "../data/graph";
import type { Contract, Player } from "../types";

/** Kolumnerna i "Team 16 Spelare" som kontraktsflödet skriver – samma som Power Appens kontraktsskärm. */
const COL = {
  signed: "KontraktSignerat",
  signedAt: "KontraktSigneratDatum",
  opened: "KontraktOppnat",
  signedBy: "KontraktSigneratAv",
  signedEmail: "KontraktSigneratEpost",
  reviewedWith: "KontraktGenomgangetMed",
  version: "KontraktVersion",
  sentTo: "ForalderEpost",
  sentAt: "KontraktSkickatForalder",
  jersey: "TrojaUtlamnad",
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const fmt = (d?: string) => (d ? new Date(`${d.slice(0, 10)}T12:00`).toLocaleDateString("sv-SE", { day: "numeric", month: "long", year: "numeric" }) : "");
const today = () => new Date().toLocaleDateString("sv-SE");

/**
 * Lagkontraktet: spelaren läser igenom det med en ledare, kryssar i, skriver sitt namn och signerar.
 * Kontraktet kan mejlas till föräldrarna, och tröjan markeras som utlämnad. Samma flöde som i Power Appen.
 */
export function ContractPanel({ player, onChanged }: { player: Player; onChanged: () => void }) {
  const [c, setC] = useState<Contract>(player.contract ?? {});
  const [jersey, setJersey] = useState(!!player.jerseyHandedOut);
  const [read, setRead] = useState(false);
  const [promise, setPromise] = useState(false);
  const [name, setName] = useState("");
  const [emails, setEmails] = useState(player.guardianEmails.join("; "));
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const full = `${player.firstName} ${player.lastName}`.trim();
  const signed = !!c.signed && c.version === CONTRACT_VERSION;
  const oldVersion = !!c.signed && c.version !== CONTRACT_VERSION;
  const leader = currentUser()?.name ?? (useMockData ? "Testledare" : "");

  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(what);
    setMsg(null);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy("");
    }
  };

  const mail = async (after: Contract) => {
    const to = emails.split(/[;,\s]+/).map((e) => e.trim()).filter(Boolean);
    if (!to.length) { setMsg({ ok: false, text: "Fyll i förälderns e-postadress först." }); return false; }
    const isSigned = !!after.signed && after.version === CONTRACT_VERSION;
    const intro = `<p>Hej!</p>${isSigned
      ? `<p>Idag har <b>${esc(full)}</b> gått igenom vårt lagkontrakt tillsammans med ${esc(after.reviewedWith ?? "en ledare")} och kvitterat ut sin matchtröja.</p>`
      : `<p>Här är lagkontraktet som vi kommer att gå igenom med <b>${esc(full)}</b> innan matchtröjan delas ut.</p>`}`;
    const footer = isSigned
      ? `<p style="color:#666;font-size:13px">Signerat ${esc(fmt(after.signedDate))} av ${esc(after.signedBy ?? "")} · Version ${esc(CONTRACT_VERSION)}</p>`
      : "";
    if (!useMockData) await sendMail(to, `THH Team 16 – Lagkontrakt för ${full}`, contractMail(intro, footer), true);
    const now = new Date().toISOString();
    await data.updatePlayerRaw(player.id, { [COL.sentTo]: to.join("; "), [COL.sentAt]: now });
    setC((x) => ({ ...x, sentTo: to.join("; "), sentDate: today() }));
    setMsg({ ok: true, text: useMockData ? `Testdata – inget mejl skickat (till ${to.join(", ")}).` : `Kontraktet är skickat till ${to.join(", ")}.` });
    return true;
  };

  const sign = () => run("sign", async () => {
    const now = new Date().toISOString();
    const by = name.trim();
    const after: Contract = { ...c, signed: true, signedDate: today(), signedBy: by, reviewedWith: leader || undefined, version: CONTRACT_VERSION };
    await data.updatePlayerRaw(player.id, {
      [COL.signed]: true,
      [COL.signedAt]: now,
      [COL.opened]: now,
      [COL.signedBy]: by,
      [COL.signedEmail]: currentUser()?.email ?? null,
      [COL.reviewedWith]: leader || null,
      [COL.version]: CONTRACT_VERSION,
    });
    setC(after);
    setMsg({ ok: true, text: `Tack ${by}! Kontraktet är signerat – dags att hämta tröjan.` });
    if (emails.trim()) await mail(after);
  });

  const toggleJersey = () => run("jersey", async () => {
    await data.updatePlayerRaw(player.id, { [COL.jersey]: !jersey });
    setJersey(!jersey);
  });

  return (
    <div className="contract">
      <div className={`contract-status ${signed ? "ok" : "no"}`}>
        {signed ? (
          <>
            <b>Läst och signerat</b> {fmt(c.signedDate)}{c.signedBy && ` av ${c.signedBy}`}
            {c.reviewedWith && <span> · genomgånget med {c.reviewedWith}</span>}
          </>
        ) : (
          <><b>Ej läst och signerat</b>{oldVersion && <span> · signerade en äldre version ({c.version ?? "okänd"}) – behöver signera {CONTRACT_VERSION}</span>}</>
        )}
        <small>
          {jersey ? "Tröjan är utlämnad" : "Tröjan är inte utlämnad"}
          {c.sentDate && ` · Skickat till förälder ${fmt(c.sentDate)}${c.sentTo ? ` (${c.sentTo})` : ""}`}
          {" · "}<span>Version {CONTRACT_VERSION}</span>
        </small>
      </div>

      <article className="contract-text">
        <h3>{CONTRACT_TITLE}</h3>
        {/* Lagets egen, fasta text (src/contract.ts) – inget som användare skriver in. */}
        <div dangerouslySetInnerHTML={{ __html: CONTRACT_HTML }} />
      </article>

      {!signed && (
        <section className="contract-sign">
          <label className="check">
            <input type="checkbox" checked={read} onChange={(e) => setRead(e.target.checked)} />
            Jag har gått igenom lagkontraktet tillsammans med en ledare
          </label>
          <label className="check">
            <input type="checkbox" checked={promise} onChange={(e) => setPromise(e.target.checked)} />
            Jag lovar att vara en bra kompis och lagkamrat i THH Team 16
          </label>
          <label>Spelarens namn
            <input value={name} placeholder="Skriv ditt namn här" onChange={(e) => setName(e.target.value)} autoComplete="off" />
          </label>
          <button type="button" className="btn primary" disabled={!read || !promise || !name.trim() || !!busy} onClick={sign}>
            {busy === "sign" ? "Signerar…" : "Signera och kvittera tröja"}
          </button>
          {leader && <p className="muted">Sparas som genomgånget med {leader}.</p>}
        </section>
      )}

      <section className="contract-mail">
        <label>Föräldrarnas e-post <small>(hämtas från listan, flera separeras med ;){config.mailFrom && ` · skickas från ${config.mailFrom}`}</small>
          <input value={emails} placeholder="foralder@exempel.se; foralder2@exempel.se" onChange={(e) => setEmails(e.target.value)} />
        </label>
        <div className="row">
          <button type="button" className="btn" disabled={!!busy} onClick={() => run("mail", async () => { await mail(c); })}>
            {busy === "mail" ? "Skickar…" : "Skicka kontraktet till förälder"}
          </button>
          <button type="button" className="btn" disabled={!signed || !!busy} onClick={toggleJersey} title={signed ? undefined : "Kontraktet behöver signeras först"}>
            {jersey ? "Tröja utlämnad – ångra" : "Markera tröja som utlämnad"}
          </button>
        </div>
      </section>

      {msg && <p className={msg.ok ? "contract-msg ok" : "error"}>{msg.text}</p>}
    </div>
  );
}
