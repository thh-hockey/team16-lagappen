// Påminnelse om betalning till föreningarna i vår cup – i samma stil som välkomstmejlet till klubbarna
// (röd toppbar, ränder, mörk hero med klubbmärket, vitt kort med rundade hörn).
import { config } from "./config";
import { esc } from "./mailLayout";
import type { CupClub } from "./types";

/** Bilder som sendMail bäddar in (cid → fil i public/). */
export const CUP_ICON_CID = "thh-cup-icon";
export const CUP_LOGO_CID = "thh-cup-logo";
export const SWISH_QR_CID = "swish-qr";

const RED = "#c8102e", INK = "#17181c", GOLD = "#a8823f", GOLD_LIGHT = "#d9b978", MUTED = "#6b6a70";

const num = (v?: string) => Math.max(0, parseInt(v ?? "", 10) || 0);
export const kr = (n: number) => `${n.toLocaleString("sv-SE")} kr`;

export interface CupFee {
  teams: number;
  teamFee: number;
  players: number;
  playerFee: number;
  leaders: number;
  freeLeaders: number;
  extraLeaders: number;
  leaderFee: number;
  total: number;
}

/** Arrangören (THH) – betalar ingen avgift. */
export const isHostClub = (c: CupClub) => config.cupPayment.hostClub.test(c.name.trim());
/** Föreningarna som betalar avgift (alla utom arrangören). */
export const payingClubs = (clubs: CupClub[]) => clubs.filter((c) => !isHostClub(c));

/** Samma uträkning som anmälningsflödet: lagavgift + spelare × 200 + ledare utöver 2 per lag × 200. */
export function cupFee(c: CupClub): CupFee {
  const p = config.cupPayment;
  const teams = c.teamCount || 0, players = num(c.players), leaders = num(c.leaders);
  const teamFee = p.teamFee[teams] ?? 0;
  const freeLeaders = teams * p.freeLeadersPerTeam;
  const extraLeaders = Math.max(0, leaders - freeLeaders);
  const playerFee = players * p.perPlayer, leaderFee = extraLeaders * p.perExtraLeader;
  return { teams, teamFee, players, playerFee, leaders, freeLeaders, extraLeaders, leaderFee, total: teamFee + playerFee + leaderFee };
}

/** Text i Swish-QR-koden: nummer, belopp och meddelande förifyllda (samma format som anmälningsmejlet). */
export const swishPayload = (amount: number, message: string) =>
  `C${config.cupPayment.swish};${amount};${message.replace(/;/g, ",").slice(0, 50)};0`;

/** "1230000000" → "123 000 00 00" */
const swishPretty = (n: string) => n.replace(/^(\d{3})(\d{3})(\d{2})(\d{2})$/, "$1 $2 $3 $4");

/** "2027-01-09" → "lördag 9 januari 2027" */
export const cupDateLabel = (iso: string) => {
  const d = new Date(`${iso}T12:00`);
  return isNaN(+d) ? "" : d.toLocaleDateString("sv-SE", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};

const firstName = (contact?: string) => contact?.trim().split(/\s+/)[0] ?? "";
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export interface ReminderInfo {
  club: CupClub;
  cupName: string;
  /** ÅÅÅÅ-MM-DD */
  date?: string;
  venue?: string;
  appUrl?: string;
}

export const reminderSubject = (i: ReminderInfo) => `${i.cupName} – vänlig påminnelse om anmälningsavgiften för ${i.club.name} 💛`;

const stripes = [[RED, 2], ["#111111", 3], ["#ffffff", 2], ["#111111", 3], [RED, 2]]
  .map(([c, h]) => `<tr><td style="height:${h}px;line-height:${h}px;font-size:0;background:${c};">&nbsp;</td></tr>`).join("");

const row = (k: string, d: string, v: string, shade: boolean) => `
<tr style="background:${shade ? "#f6f9fb" : "#ffffff"};">
  <td style="padding:10px 14px;font-size:15px;">${k}</td>
  <td style="padding:10px 14px;font-size:14px;color:${MUTED};">${d}</td>
  <td style="padding:10px 14px;font-size:15px;text-align:right;white-space:nowrap;">${v}</td>
</tr>`;

export function paymentReminderMail(i: ReminderInfo): string {
  const { club } = i;
  const f = cupFee(club);
  const p = config.cupPayment;
  const name = esc(club.name);
  const hi = firstName(club.contact);
  const date = i.date ? cupDateLabel(i.date) : "";
  const when = [i.venue && `i ${esc(i.venue)}`, date].filter(Boolean).join(" ");
  const appUrl = i.appUrl ?? "";
  const lines = [
    row("Lagavgift", `${f.teams} lag`, kr(f.teamFee), false),
    row("Spelare", `${f.players} spelare × ${kr(p.perPlayer)}`, kr(f.playerFee), true),
    row("Extra ledare", f.extraLeaders ? `${f.extraLeaders} ledare utöver de ${f.freeLeaders} som ingår` : `${f.leaders} ledare – ${f.freeLeaders} ingår`, kr(f.leaderFee), false),
  ].join("");

  return `<div data-thh-mail style="margin:0;padding:0;background:#eef3f7;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#eef3f7;">Hej${hi ? ` ${esc(hi)}` : ""}! En vänlig påminnelse om avgiften till ${esc(i.cupName)} – ${kr(f.total)}.${p.swish ? " Swish-koden är förifylld." : ""}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef3f7;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${INK};">

<tr><td style="background:${RED};padding:14px 22px;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="width:44px;"><img src="cid:${CUP_ICON_CID}" width="40" height="40" alt="THH" style="display:block;border:0;border-radius:50%;"></td>
    <td style="padding-left:12px;color:#ffffff;">
      <div style="font-size:17px;font-weight:800;line-height:1.2;">${esc(i.cupName)}</div>
      ${date ? `<div style="font-size:13px;opacity:.85;line-height:1.3;">${cap(date)}</div>` : ""}
    </td>
  </tr></table>
</td></tr>
${stripes}

<tr><td align="center" style="background:${INK};background-image:linear-gradient(180deg,#2a2b31 0%,${INK} 70%);padding:30px 24px 28px;">
  <div style="font-size:15px;letter-spacing:10px;color:${GOLD_LIGHT};line-height:1;margin:0 0 14px;">✦ ✦ ✦</div>
  <img src="cid:${CUP_LOGO_CID}" width="110" height="110" alt="Tyresö Hanviken Hockey" style="display:block;border:0;width:110px;height:110px;margin:0 auto;">
  ${date ? `<div style="margin-top:16px;font-size:12px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:${GOLD_LIGHT};">${date}</div>` : ""}
  <div style="margin-top:6px;font-size:30px;font-weight:900;line-height:1.15;color:#ffffff;">Vi ses snart, <span style="color:#ff3b52;">${name}</span>!</div>
  <div style="margin-top:16px;"><span style="display:inline-block;border:1px solid ${GOLD};border-radius:999px;padding:6px 16px;font-size:13px;font-weight:700;color:#f1dfb4;background:#221d17;">💛 Vänlig påminnelse om anmälningsavgiften</span></div>
</td></tr>

<tr><td style="padding:30px 36px 6px;font-size:16px;line-height:1.6;">
  <p style="margin:0 0 14px;font-size:20px;font-weight:800;">Hej${hi ? ` ${esc(hi)}` : ""}! 👋</p>
  <p style="margin:0 0 14px;">Vad roligt att <b>${name}</b> kommer till <b>${esc(i.cupName)}</b>${when ? ` ${when}` : ""} – vi längtar verkligen efter att få träffa er!</p>
  <p style="margin:0;">När vi gick igenom anmälningarna kunde vi inte se att anmälningsavgiften har kommit in än. Det är lätt hänt när det är mycket på gång, så här kommer allt ni behöver samlat på ett ställe 😊</p>
</td></tr>

<tr><td style="padding:22px 36px 4px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fff5f6;border:2px solid ${RED};border-radius:16px;">
    <tr><td style="padding:16px 20px 4px;">
      <div style="font-size:12px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:${RED};">Att betala för ${name}</div>
      <div style="font-size:34px;font-weight:900;line-height:1.2;color:${INK};margin-top:2px;">${kr(f.total)}</div>
    </td></tr>
    <tr><td style="padding:8px 8px 10px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-radius:12px;overflow:hidden;">${lines}</table>
    </td></tr>
  </table>
</td></tr>

${p.swish ? `<tr><td style="padding:22px 36px 4px;">
  <div style="font-size:12px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:${GOLD};margin-bottom:10px;">Enklast med Swish</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f6f9fb;border:1px solid #dde5ec;border-radius:16px;">
    <tr>
      <td width="190" align="center" style="padding:16px 8px 16px 16px;vertical-align:middle;">
        <img src="cid:${SWISH_QR_CID}" width="170" height="170" alt="Swish-QR-kod" style="display:block;border:0;width:170px;height:170px;border-radius:12px;background:#ffffff;">
      </td>
      <td style="padding:16px 18px 16px 10px;font-size:15px;line-height:1.6;vertical-align:middle;">
        <b>Öppna Swish och skanna koden</b> – belopp och meddelande är redan ifyllda.<br>
        <span style="color:${MUTED};font-size:14px;">Swishnummer</span><br><b style="font-size:17px;">${swishPretty(p.swish)}</b><br>
        <span style="color:${MUTED};font-size:14px;">Meddelande</span><br><b>${name}</b>
      </td>
    </tr>
  </table>
</td></tr>` : ""}

${p.clearing && p.account ? `<tr><td style="padding:16px 36px 4px;">
  <div style="font-size:12px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:${GOLD};margin-bottom:10px;">${p.swish ? "Eller via bankkonto" : "Betala via bankkonto"}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fbf6ec;border:1px solid #ead9b5;border-radius:16px;">
    <tr><td style="padding:14px 18px;font-size:15px;line-height:1.7;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td style="color:${MUTED};font-size:14px;padding:7px 0;">Clearingnummer</td><td style="text-align:right;font-weight:800;padding:7px 0;">${p.clearing}</td></tr>
        <tr><td style="color:${MUTED};font-size:14px;padding:7px 0;border-top:1px solid #ead9b5;">Kontonummer</td><td style="text-align:right;font-weight:800;padding:7px 0;border-top:1px solid #ead9b5;">${p.account}</td></tr>
        <tr><td style="color:${MUTED};font-size:14px;padding:7px 0;border-top:1px solid #ead9b5;">Belopp</td><td style="text-align:right;font-weight:800;padding:7px 0;border-top:1px solid #ead9b5;">${kr(f.total)}</td></tr>
        <tr><td style="color:${MUTED};font-size:14px;padding:7px 0;border-top:1px solid #ead9b5;">Meddelande</td><td style="text-align:right;font-weight:800;padding:7px 0;border-top:1px solid #ead9b5;">${name}</td></tr>
      </table>
    </td></tr>
  </table>
</td></tr>` : ""}

<tr><td style="padding:20px 36px 4px;font-size:15px;line-height:1.6;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${INK};border-radius:14px;">
    <tr><td style="padding:16px 18px;color:#e9e9ee;"><b style="color:#ffffff;">Har ni redan betalat?</b> Då ber vi om ursäkt för påminnelsen och säger stort tack! Svara gärna på det här mejlet så stämmer vi av – det är säkert vi som har missat något.</td></tr>
  </table>
</td></tr>

${appUrl ? `<tr><td align="center" style="padding:24px 36px 4px;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
    <td align="center" style="background:${RED};border-radius:999px;box-shadow:0 8px 20px rgba(200,16,46,.3);">
      <a href="${esc(appUrl)}" style="display:inline-block;padding:14px 32px;font-size:16px;font-weight:800;color:#ffffff;text-decoration:none;">Öppna cupens app →</a>
    </td>
  </tr></table>
  <div style="margin-top:10px;font-size:14px;color:${MUTED};">Spelschema, omklädningsrum, lunchtider och allt annat inför cupen.</div>
</td></tr>` : ""}

<tr><td style="padding:22px 36px 30px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #dde5ec;">
    <tr><td style="padding-top:18px;font-size:15px;line-height:1.6;">
      Tack på förhand – vi ses på isen! 🏒<br>
      Varma hälsningar från oss alla i<br>
      <b>THH Team 16 · Tyresö Hanviken Hockey</b><br>
      <span style="color:${MUTED};">Frågor? Svara bara på det här mejlet.</span>
    </td></tr>
  </table>
</td></tr>

${stripes}
<tr><td align="center" style="background:${INK};padding:14px 20px;font-size:12px;color:#a5a2a8;">Tyresö Hanviken Hockey · Team 16 · ${esc(i.cupName)}</td></tr>
</table>
</td></tr>
</table>
</div>`;
}
