// Listorna (och tillagda kolumner) som appen behöver utöver de som Power Appen redan hade.
// Admin-sidan jämför med SharePoint och skapar det som saknas. Appen hittar kolumnerna på visningsnamn,
// så interna namn hålls rena (utan å/ä/ö) och visningsnamnen är de svenska.

export type ColKind = "text" | "note" | "date" | "number" | "bool" | "link" | { choice: string[] };

export interface ColSpec {
  /** Internt namn (bara a–z, 0–9). */
  name: string;
  /** Visningsnamn – det appen letar efter. */
  display: string;
  kind: ColKind;
}

export interface ListSpec {
  name: string;
  /** Vad listan används till. */
  purpose: string;
  /** false = listan finns redan sedan Power Appen; bara kolumner läggs till. */
  create: boolean;
  columns: ColSpec[];
  /** Steg som måste göras för hand i SharePoint. */
  manual?: string;
}

export const LIST_SPECS: ListSpec[] = [
  {
    name: "Cuper",
    purpose: "Andra föreningars cuper som laget åker på (Cup → Andra cuper).",
    create: true,
    columns: [
      { name: "Arrangor", display: "Arrangör", kind: "text" },
      { name: "Datum", display: "Datum", kind: "date" },
      { name: "Slutdatum", display: "Slutdatum", kind: "date" },
      { name: "Plats", display: "Plats", kind: "text" },
      { name: "Lank", display: "Länk", kind: "link" },
      { name: "SistaAnmalan", display: "Sista anmälan", kind: "date" },
      { name: "Avgift", display: "Avgift", kind: "text" },
      { name: "AntalLag", display: "Antal lag", kind: "number" },
      { name: "Niva", display: "Nivå", kind: "text" },
      { name: "Status", display: "Status", kind: { choice: ["Intresse", "Anmäld", "Bekräftad", "Avböjd"] } },
      { name: "Betalat", display: "Betalat", kind: "bool" },
      { name: "Anteckningar", display: "Anteckningar", kind: "note" },
    ],
  },
  {
    name: "Närvaro",
    purpose: "Vilka ledare som har appen öppen just nu (Inne nu).",
    create: true,
    columns: [
      { name: "Namn", display: "Namn", kind: "text" },
      { name: "Epost", display: "Epost", kind: "text" },
    ],
    manual: "Stäng av versionshanteringen (Listinställningar → Versionsinställningar → Ingen versionshantering), annars sparas en ny version varje minut.",
  },
  {
    name: "Matcher",
    purpose: "Lagindelningen (Lag 1, Lag 2 …) och matchtypen.",
    create: false,
    columns: [
      { name: "Lag", display: "Lag", kind: "text" },
      { name: "Typ", display: "Typ", kind: { choice: ["Poolspel", "Seriematch", "Träningsmatch", "Cup"] } },
    ],
  },
];

export interface ListStatus {
  name: string;
  exists: boolean;
  /** Visningsnamn på kolumner som saknas. */
  missing: string[];
  /** Länk till listans inställningar i SharePoint (när listan finns). */
  settingsUrl?: string;
}

/** Jämför utan hänsyn till versaler, mellanslag och kodade tecken. */
export const simpleName = (s: string) => s.toLowerCase().replace(/[\s_]|x0020/g, "");

export const hasColumn = (cols: { name: string; displayName: string }[], c: ColSpec) =>
  cols.some((x) => [x.name, x.displayName].some((n) => simpleName(n) === simpleName(c.display) || simpleName(n) === simpleName(c.name)));

/** Kolumnens definition för Graph (columnDefinition). */
export function columnDefinition(c: ColSpec): Record<string, unknown> {
  const base = { name: c.name, displayName: c.display };
  const k = c.kind;
  if (typeof k === "object") return { ...base, choice: { choices: k.choice, displayAs: "dropDownMenu", allowTextEntry: false } };
  switch (k) {
    case "note": return { ...base, text: { allowMultipleLines: true, linesForEditing: 6, textType: "plain" } };
    case "date": return { ...base, dateTime: { format: "dateOnly" } };
    case "number": return { ...base, number: { decimalPlaces: "none" } };
    case "bool": return { ...base, boolean: {} };
    case "link": return { ...base, hyperlinkOrPicture: { isPicture: false } };
    default: return { ...base, text: {} };
  }
}
