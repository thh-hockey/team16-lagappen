import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { currentUser } from "../auth";
import { config, useMockData } from "../config";
import type { CupAppData } from "../cupApp";
import { CUP_ICON_CID, CUP_LOGO_CID, cupFee, kr, payingClubs, paymentReminderMail, reminderSubject, swishPayload, SWISH_QR_CID, type ReminderInfo } from "../cupMail";
import { sendMail } from "../data/graph";
import type { CupClub } from "../types";

const qrDataUrl = (c: CupClub) => QRCode.toDataURL(swishPayload(cupFee(c).total, c.name), { width: 340, margin: 1, errorCorrectionLevel: "M" });

/** Mejlet som det ser ut för mottagaren: inbäddade bilder (cid) byts mot riktiga bilder. */
const previewHtml = (html: string, qr: string) => html
  .replaceAll(`cid:${CUP_ICON_CID}`, `${import.meta.env.BASE_URL}mail-cup-icon.png`)
  .replaceAll(`cid:${CUP_LOGO_CID}`, `${import.meta.env.BASE_URL}mail-cup-logo.png`)
  .replaceAll(`cid:${SWISH_QR_CID}`, qr);

/** Personlig påminnelse om betalning till varje förening som inte har betalat – ett mejl per förening. */
export function PayReminder({ clubs, cupApp, cupName, onClose }: { clubs: CupClub[]; cupApp: CupAppData | null; cupName: string; onClose: () => void }) {
  const unpaid = useMemo(() => payingClubs(clubs).filter((c) => !c.paid && c.email), [clubs]);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(unpaid.map((c) => c.id)));
  const [shown, setShown] = useState(unpaid[0]?.id ?? "");
  const [qr, setQr] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const me = currentUser()?.email ?? (useMockData ? "testledare@example.com" : "");

  const info = (club: CupClub): ReminderInfo => ({
    club, cupName: cupApp?.name ?? cupName, date: cupApp?.date, venue: cupApp?.venue?.name, appUrl: cupApp?.appUrl,
  });
  const club = unpaid.find((c) => c.id === shown);

  useEffect(() => {
    let live = true;
    if (club) qrDataUrl(club).then((u) => { if (live) setQr(u); });
    return () => { live = false; };
  }, [club]);

  const send = async (c: CupClub, to: string[], test: boolean) => {
    const url = await qrDataUrl(c);
    const subject = (test ? "TEST – " : "") + reminderSubject(info(c));
    const images = config.cupPayment.swish ? [{ cid: SWISH_QR_CID, name: "swish.png", base64: url.split(",")[1] }] : [];
    if (!useMockData) await sendMail(to, subject, paymentReminderMail(info(c)), true, "", images, config.cupMailFrom);
  };

  const sendTest = async () => {
    if (!club || !me) return;
    setBusy(true); setStatus("Skickar testmejl…");
    try {
      await send(club, [me], true);
      setStatus(useMockData ? `Testdata – inget mejl skickat (till ${me}).` : `✓ Testmejlet för ${club.name} är skickat till ${me}.`);
    } catch (e) { setStatus("Kunde inte skicka: " + (e as Error).message); }
    setBusy(false);
  };

  const sendAll = async () => {
    const list = unpaid.filter((c) => picked.has(c.id));
    if (!list.length || !confirm(`Skicka påminnelse om betalning till ${list.length} förening${list.length > 1 ? "ar" : ""}?`)) return;
    setBusy(true);
    const failed: string[] = [];
    for (const [i, c] of list.entries()) {
      setStatus(`Skickar ${i + 1} av ${list.length} (${c.name})…`);
      try { await send(c, [c.email!], false); } catch (e) { failed.push(`${c.name}: ${(e as Error).message}`); }
    }
    setStatus(failed.length ? `Kunde inte skicka till ${failed.length}: ${failed.join(" · ")}` : useMockData ? `Testdata – inget mejl skickat (${list.length} föreningar).` : `✓ Påminnelsen är skickad till ${list.length} förening${list.length > 1 ? "ar" : ""}.`);
    setBusy(false);
  };

  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return createPortal(
    <div className="modal" onClick={onClose}>
      <div className="modal-body form wide pay-reminder" onClick={(e) => e.stopPropagation()}>
        <div className="eyebrow">Skicka påminnelse om betalning</div>
        {!unpaid.length ? <p>Alla föreningar med e-postadress har betalat. 🎉</p> : <>
          {(!config.cupPayment.swish || !config.cupPayment.account) && (
            <div className="error">Betaluppgifter saknas ({[!config.cupPayment.swish && "Swishnummer", !config.cupPayment.account && "kontonummer"].filter(Boolean).join(", ")}). Lägg in GitHub-variablerna VITE_CUP_SWISH, VITE_CUP_CLEARING och VITE_CUP_ACCOUNT och publicera igen – annars utelämnas de delarna i mejlet.</div>
          )}
          <p className="muted">Skickas från {config.cupMailFrom}. Ett personligt mejl till varje förening, med belopp, Swish-kod och kontonummer. Klicka på en förening för att se dess mejl.</p>
          <ul className="pay-list">
            {unpaid.map((c) => (
              <li key={c.id} className={c.id === shown ? "on" : ""}>
                <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} aria-label={`Skicka till ${c.name}`} />
                <button type="button" onClick={() => setShown(c.id)}>
                  <b>{c.name}</b><span>{c.contact ? `${c.contact} · ` : ""}{c.email}</span>
                </button>
                <em>{kr(cupFee(c).total)}</em>
              </li>
            ))}
          </ul>
          {club && qr && (
            <iframe className="pay-preview" title={`Förhandsvisning för ${club.name}`} srcDoc={previewHtml(paymentReminderMail(info(club)), qr)} />
          )}
        </>}
        {status && <p>{status}</p>}
        <div className="row end">
          <button className="btn" onClick={onClose}>Stäng</button>
          {club && <button className="btn" onClick={sendTest} disabled={busy || !me} title={me ? `Skickar ${club.name}s mejl till ${me}` : ""}>Testmejl till mig</button>}
          {!!unpaid.length && <button className="btn primary" onClick={sendAll} disabled={busy || !picked.size}>Skicka till {picked.size} förening{picked.size === 1 ? "" : "ar"}</button>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
