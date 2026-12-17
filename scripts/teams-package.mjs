// Bygger Teams-paketet (zip med manifest och ikoner) som laddas upp i Teams.
// Användning:  APP_URL=https://thh-hockey.github.io/team16-lagappen/ npm run teams:package
// Resultat:    teams/build/THH-Lagappen.zip
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import * as zlib from "node:zlib";

// zlib.crc32 finns från Node 22 – egen variant för äldre Node (t.ex. Azure Cloud Shell).
const crc32 = zlib.crc32 ?? ((buf) => {
  let c = ~0;
  for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
});

const appUrl = process.env.APP_URL;
if (!appUrl || !appUrl.startsWith("https://")) {
  console.error("Ange appens adress (https) i APP_URL, t.ex.\n  APP_URL=https://thh-hockey.github.io/team16-lagappen/ npm run teams:package");
  process.exit(1);
}
const url = appUrl.endsWith("/") ? appUrl : appUrl + "/";
const domain = new URL(url).host;

const manifest = readFileSync("teams/manifest.json", "utf8").replaceAll("{{APP_URL}}", url).replaceAll("{{APP_DOMAIN}}", domain);
JSON.parse(manifest); // fel här = trasigt manifest

const files = [
  ["manifest.json", Buffer.from(manifest)],
  ["color.png", readFileSync("teams/color.png")],
  ["outline.png", readFileSync("teams/outline.png")],
];

// Minimal zip utan komprimering – räcker för Teams och kräver inga beroenden.
const parts = [], central = [];
let offset = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1; // 2026-01-01
for (const [name, data] of files) {
  const n = Buffer.from(name), crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(DOS_DATE, 12); local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26);
  const cen = Buffer.alloc(46);
  cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(DOS_DATE, 14); cen.writeUInt32LE(crc, 16);
  cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(data.length, 24); cen.writeUInt16LE(n.length, 28); cen.writeUInt32LE(offset, 42);
  parts.push(local, n, data);
  central.push(cen, n);
  offset += 30 + n.length + data.length;
}
const cdir = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cdir.length, 12); end.writeUInt32LE(offset, 16);

mkdirSync("teams/build", { recursive: true });
writeFileSync("teams/build/THH-Lagappen.zip", Buffer.concat([...parts, cdir, end]));
console.log(`Klart: teams/build/THH-Lagappen.zip  (adress ${url})`);
