// Mejlmall i samma stil som välkomstmejlet till cupens klubbar: svart sidhuvud med klubbmärket och guldlinje,
// vita block med röd/guld kant, svarta rubrikband med ✦ och svart sidfot. Allt med inline-stil för mejlklienter.

export const RED = "#C41230";
export const GOLD = "#9B7D2E";
export const INK = "#1a1a1a";
/** Klubbmärket skickas som inbäddad bild med det här id:t (se sendMail). */
export const LOGO_CID = "thh-logo";

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export interface MailBlock {
  /** Rubrikband ovanför blocket ("Sammanfattning"). */
  heading?: string;
  html: string;
  /** Färgad kant till vänster. */
  accent?: "red" | "gold";
  center?: boolean;
}

export interface MailOptions {
  /** Liten guldtext under "THH Team 16" i sidhuvudet, t.ex. "Lagkontrakt & matchtröja". */
  kicker: string;
  blocks: MailBlock[];
  /** Rad under "Tyresö Hanviken Hockey" i sidfoten. */
  signoff?: string;
}

const P = `margin:0 0 15px 0;color:#555555;line-height:1.6;font-size:15px`;
export const mailP = (html: string) => `<p style="${P}">${html}</p>`;

/** Tabell med etikett och värde, som anmälningsuppgifterna i välkomstmejlet. */
export const mailFacts = (rows: [string, string][]) => `
<table style="width:100%;border-collapse:separate;border-spacing:0;background-color:#f6f9fb;border:1px solid #dde5ec;border-radius:14px;padding:4px 16px;margin:0 0 15px 0">
  ${rows.map(([k, v], i) => `<tr>
    <td style="padding:8px 0;color:#888888;font-size:13px;width:40%;vertical-align:top${i ? ";border-top:1px solid #e6edf2" : ""}">${k}</td>
    <td style="padding:8px 0;color:${INK};font-weight:bold${i ? ";border-top:1px solid #e6edf2" : ""}">${v}</td>
  </tr>`).join("")}
</table>`;

/** Gör om enkel HTML (h3, ul, li, p) till mejlstil. */
export const mailStyle = (html: string) => html
  .replace(/<h3>/g, `<h3 style="margin:22px 0 8px 0;color:${RED};font-size:16px;letter-spacing:.5px">`)
  .replace(/<ul>/g, `<ul style="margin:0 0 6px 0;padding-left:20px;color:#555555;line-height:1.6;font-size:15px">`)
  .replace(/<li>/g, `<li style="margin:0 0 4px 0">`)
  .replace(/<p>/g, `<p style="${P}">`);

export function mailLayout({ kicker, blocks, signoff = "Vi ses på isen! 🏒" }: MailOptions) {
  const block = (b: MailBlock) => `
  ${b.heading ? `<div style="background-color:${INK};padding:12px 30px">
    <h2 style="color:${GOLD};margin:0;font-size:13px;letter-spacing:2px;text-transform:uppercase;font-family:Arial,sans-serif">✦ ${b.heading}</h2>
  </div>` : ""}
  <div style="background-color:#ffffff;padding:22px 30px 10px 30px;${b.accent ? `border-left:4px solid ${b.accent === "red" ? RED : GOLD};` : ""}${b.center ? "text-align:center;" : ""}">
    ${b.html}
  </div>`;

  // Ljus bakgrund runt ett kort med rundade hörn (18px), som i välkomstmejlet. Outlook för Windows
  // visar hörnen fyrkantiga, men allt annat ser likadant ut där.
  return `<table data-thh-mail role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#eef3f7;font-family:Arial,sans-serif">
<tr><td style="padding:24px 12px">
<div style="max-width:600px;margin:0 auto;background-color:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 6px 24px rgba(23,24,28,.10)">
  <div style="background-color:${INK};padding:20px 30px;border-bottom:4px solid ${GOLD}">
    <table style="width:100%;border-collapse:collapse"><tr>
      <td style="vertical-align:middle;width:70px"><img src="cid:${LOGO_CID}" width="66" height="60" alt="THH" style="display:block;border:0"></td>
      <td style="vertical-align:middle;padding-left:15px">
        <h1 style="color:#ffffff;margin:0;font-size:22px;letter-spacing:2px;text-transform:uppercase">THH Team 16</h1>
        <p style="color:${GOLD};margin:4px 0 0 0;font-size:12px;letter-spacing:1px;text-transform:uppercase">${kicker}</p>
      </td>
    </tr></table>
  </div>
  ${blocks.map(block).join("")}
  <div style="background-color:${INK};padding:25px 30px;text-align:center;border-top:4px solid ${GOLD}">
    <p style="color:${GOLD};margin:0 0 5px 0;font-size:16px;font-weight:bold;letter-spacing:1px">TYRESÖ HANVIKEN HOCKEY</p>
    <p style="color:#888888;margin:0;font-size:12px">${signoff}</p>
  </div>
</div>
</td></tr>
</table>`;
}
