// Hämtar A-lagets (Hockeyettan) spelschema och tabelläge från stats.swehockey.se och skriver public/a-lag.json,
// som startsidan läser. Webbläsaren kan inte hämta från swehockey själv (CORS), därför görs det här vid bygget.
// Användning:  node scripts/a-lag.mjs
// Ny säsong/serie: ändra A_LAG_SERIER (kommaseparerade serie-id:n från adressen på swehockey, t.ex. .../Schedule/21041).
// Går hämtningen inte att göra behålls den gamla filen och bygget fortsätter.
import { readFileSync, writeFileSync } from "node:fs";

const SERIER = (process.env.A_LAG_SERIER || "21041").split(",").map((s) => s.trim()).filter(Boolean);
const EGET_LAG = "Hanvikens SK"; // så heter laget på swehockey
const EGET_NAMN = "Tyresö Hanviken"; // så visas det i appen
const OUT = "public/a-lag.json";

const unescape = (s) =>
  s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ");
const text = (s) => unescape(s.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
const rows = (html) =>
  [...html.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)].map((m) => [...m[1].matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map((c) => text(c[1])));
const name = (lag) => (lag === EGET_LAG ? EGET_NAMN : lag);

async function get(url) {
  const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (THH Team 16)" }, signal: AbortSignal.timeout(40_000) });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.text();
}

async function schedule(id) {
  const html = await get(`https://stats.swehockey.se/ScheduleAndResults/Schedule/${id}`);
  const games = [];
  for (const cells of rows(html)) {
    // [omgång?, "ÅÅÅÅ-MM-DD HH:MM", "Hemma - Borta", resultat, (perioder), publik, arena, serie] – kolumnerna varierar något
    const when = cells.find((c) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(c));
    const game = cells.find((c) => c.includes(" - ") && c.includes(EGET_LAG));
    if (!when || !game) continue;
    const [home, away] = game.split(" - ").map((s) => s.trim());
    if (!home || !away) continue;
    const i = cells.indexOf(game);
    const score = /^(\d+) - (\d+)$/.exec(cells[i + 1] ?? "");
    const isHome = home === EGET_LAG;
    const rest = cells.slice(i + 1).filter((c) => c && !/^\d+ - \d+$/.test(c) && !/^\(.*\)$/.test(c) && !/^\d+$/.test(c));
    games.push({
      date: when.replace(" ", "T"),
      home: isHome,
      opponent: name(isHome ? away : home),
      venue: rest[0] || undefined,
      series: rest[1] || undefined,
      // Mål från vårt perspektiv: [gjorda, insläppta]
      score: score ? (isHome ? [Number(score[1]), Number(score[2])] : [Number(score[2]), Number(score[1])]) : undefined,
    });
  }
  return games;
}

async function standings(id) {
  const html = await get(`https://stats.swehockey.se/ScheduleAndResults/Standings/${id}`);
  for (const chunk of html.split("<table").slice(1)) {
    if (!chunk.includes(EGET_LAG) || !chunk.includes("GF:GA")) continue;
    const table = rows(chunk)
      .filter((c) => c.length >= 9 && /^\d+$/.test(c[0]) && /^\d+:\d+/.test(c[6]))
      .map((c) => ({ pos: Number(c[0]), team: c[1], games: Number(c[2]), points: Number(c[8]) }));
    const me = table.find((x) => x.team === EGET_LAG);
    if (me) return { pos: me.pos, of: table.length, games: me.games, points: me.points };
  }
  return undefined;
}

try {
  const games = (await Promise.all(SERIER.map(schedule))).flat().sort((a, b) => a.date.localeCompare(b.date));
  if (!games.length) throw new Error("inga matcher hittades – har sidan ändrats?");
  const table = await standings(SERIER[SERIER.length - 1]).catch(() => undefined);
  const out = { updated: new Date().toISOString(), team: EGET_NAMN, table, games, source: `https://stats.swehockey.se/ScheduleAndResults/Schedule/${SERIER.at(-1)}` };
  writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
  const next = games.find((g) => g.home && !g.score);
  console.log(`A-laget: ${games.length} matcher${table ? `, plats ${table.pos}` : ""}. Nästa hemmamatch: ${next ? `${next.date} mot ${next.opponent}` : "–"}`);
} catch (e) {
  let old = "";
  try { old = JSON.parse(readFileSync(OUT, "utf8")).updated; } catch { /* ingen tidigare fil */ }
  console.warn(`VARNING: A-lagets schema kunde inte hämtas (${e.message}). ${old ? `Behåller filen från ${old}.` : "Startsidan visar inget om A-laget."}`);
}
