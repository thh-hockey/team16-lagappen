// Lagkontraktet – samma text och version som i Power Appen (nfKontraktHtml / nfKontraktVersion).
// Höj versionen när texten ändras inför ny säsong – då behöver alla signera igen.
import { esc, GOLD, mailFacts, mailLayout, mailP, mailStyle, RED } from "./mailLayout";
import type { Player } from "./types";

export const CONTRACT_VERSION = "2026-1";
export const CONTRACT_TITLE = "THH Team 16 – Vårt lagkontrakt";

/** Kontraktets text (HTML). Visas i appen och skickas i mejlet till föräldrarna. */
export const CONTRACT_HTML = `
<p>Välkommen till en ny säsong! Innan du får din matchtröja går vi igenom vad vi tycker är viktigt i vårt lag. När du signerar lovar du att göra ditt bästa för att följa det här.</p>

<h3>🤝 Jag är en bra kompis</h3>
<ul>
  <li>Jag säger hej till alla i laget – inte bara till mina bästa kompisar.</li>
  <li>Alla får vara med. Ingen ska lämnas utanför, varken i omklädningsrummet, på isen eller i chatten.</li>
  <li>Jag skrattar <b>med</b> andra, aldrig <b>åt</b> andra.</li>
  <li>Om någon är ledsen eller blir retad säger jag ifrån eller berättar för en ledare.</li>
</ul>

<h3>🏒 Jag är en bra lagkamrat</h3>
<ul>
  <li>Vi vinner tillsammans och vi förlorar tillsammans.</li>
  <li>Jag peppar mina lagkamrater – särskilt när någon har gjort ett misstag. Alla gör misstag, det är så man lär sig.</li>
  <li>Jag passar, hjälper till i försvaret och blir glad när någon annan gör mål.</li>
  <li>Jag hjälper till att bära, plocka puckar och städa efter oss.</li>
</ul>

<h3>⏰ På träning</h3>
<ul>
  <li>Jag kommer i tid och har med mig min utrustning.</li>
  <li>Jag lyssnar när tränaren pratar och är tyst när någon förklarar en övning.</li>
  <li>Jag försöker alltid göra mitt bästa, även på övningar som är svåra eller tråkiga.</li>
</ul>

<h3>🏆 På match</h3>
<ul>
  <li>Jag spelar schysst och håller mig till reglerna.</li>
  <li>Jag visar respekt för motståndarna, domarna, ledarna och publiken.</li>
  <li>Jag tackar motståndarlaget efter matchen, oavsett om vi har vunnit eller förlorat.</li>
  <li>Jag blir inte arg på domaren. Domare kan också göra fel, precis som vi.</li>
</ul>

<h3>👕 Min matchtröja</h3>
<ul>
  <li>När jag har på mig tröjan representerar jag hela THH Team 16.</li>
  <li>Jag är rädd om tröjan och tar med den hem efter matchen.</li>
  <li>Tröjan är min så länge jag spelar i laget. Om jag slutar lämnar jag tillbaka den.</li>
</ul>

<h3>💬 Om något känns fel</h3>
<p>Om du är ledsen, har blivit illa behandlad eller har sett att någon annan har blivit det: berätta för en ledare eller för din förälder. Du blir aldrig en skvallerbytta för att du säger till. Du hjälper laget.</p>

<p><b>Kom ihåg: vi har roligt tillsammans, vi blir bättre tillsammans och vi är ett lag. 💚</b></p>
`;

/** Signerat – och det är den här säsongens version (annars behöver spelaren signera igen). */
export const contractSigned = (p: Pick<Player, "contract">) => !!p.contract?.signed && p.contract.version === CONTRACT_VERSION;

export interface ContractMailInfo {
  player: string;
  number?: number;
  signed: boolean;
  /** "2026-12-04 14:40" */
  signedAt?: string;
  signedBy?: string;
  reviewedWith?: string;
  jerseyHandedOut?: boolean;
}

/**
 * Kontraktet som mejl till föräldrarna, i samma stil som välkomstmejlet till cupens klubbar. Avsnitten om
 * matchtröjan och "Om något känns fel" lyfts ut i egna block.
 */
export function contractMail(i: ContractMailInfo) {
  const parts = CONTRACT_HTML.split(/(?=<h3>)/);
  const intro = parts[0];
  const sections = parts.slice(1);
  const isJersey = (x: string) => x.includes("👕");
  const isWrong = (x: string) => x.includes("💬");
  const strip = (x: string) => x.replace(/<h3>[\s\S]*?<\/h3>/, "");
  const [wrongText, closing] = (sections.find(isWrong) ?? "").split(/(?=<p><b>)/);
  const name = esc(i.player);

  const greeting = i.signed
    ? `Idag har <b>${name}</b> gått igenom vårt lagkontrakt${i.reviewedWith ? ` tillsammans med ${esc(i.reviewedWith)}` : ""} och kvitterat ut sin matchtröja. 🎉`
    : `Här är lagkontraktet som vi kommer att gå igenom med <b>${name}</b> innan matchtröjan delas ut.`;

  const facts: [string, string][] = [
    ["Spelare", `${name}${i.number != null ? ` <span style="color:${GOLD}">#${i.number}</span>` : ""}`],
    ["Kontrakt", i.signed ? `<span style="color:#2e8b57">✓ Signerat</span>` : `<span style="color:${RED}">Inte signerat ännu</span>`],
  ];
  if (i.signed && i.signedAt) facts.push(["Signerat", `${esc(i.signedAt)}${i.signedBy ? ` av ${esc(i.signedBy)}` : ""}`]);
  if (i.reviewedWith) facts.push(["Genomgånget med", esc(i.reviewedWith)]);
  facts.push(["Matchtröja", i.signed || i.jerseyHandedOut ? "✓ Kvitterad" : "Delas ut när kontraktet är signerat"]);
  facts.push(["Version", CONTRACT_VERSION]);

  return mailLayout({
    kicker: "Lagkontrakt & matchtröja",
    signoff: "Tack för att ni är med – vi ses på isen! 🏒",
    blocks: [
      { accent: "red", html: mailP("Hej!") + mailP(greeting) + mailP("Prata gärna om det hemma också – det gör stor skillnad när vi vuxna säger samma sak.") },
      { heading: "Sammanfattning", html: mailFacts(facts) + "<div style=\"height:12px\"></div>" },
      { heading: "Vårt lagkontrakt", html: mailStyle(intro + sections.filter((x) => !isJersey(x) && !isWrong(x)).join("")) },
      { heading: "Matchtröjan", accent: "gold", html: mailStyle(strip(sections.find(isJersey) ?? "")) },
      { heading: "Om något känns fel", accent: "gold", html: mailStyle(strip(wrongText ?? "")) + (closing ? mailStyle(closing) : "") },
      { accent: "gold", html: mailP("Har ni frågor? Svara på det här mejlet så når ni ledarna.") },
    ],
  });
}
