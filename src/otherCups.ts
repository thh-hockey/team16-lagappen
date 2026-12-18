import type { Match, OtherCup } from "./types";

export const today = () => new Date().toLocaleDateString("sv-SE");
export const daysTo = (day: string) => Math.round((new Date(`${day}T12:00`).getTime() - new Date(`${today()}T12:00`).getTime()) / 86400000);
export const going = (c: OtherCup) => c.status === "Anmäld" || c.status === "Bekräftad";
export const inDays = (n: number) => (n === 0 ? "idag" : n === 1 ? "imorgon" : n < 0 ? `för ${-n} dagar sedan` : `om ${n} dagar`);

/**
 * Uttagningen till en cup = matchen med cupens namn inom cupens datum. Typen kollas inte: utan kolumnen Typ
 * i listan Matcher gissas typen från namnet, och "Vinterpucken" skulle då inte hittas.
 */
export function cupMatch(c: OtherCup, matches: Match[]) {
  if (!c.start) return undefined;
  const end = c.end || c.start;
  return matches.find((m) => {
    const d = new Date(m.date).toLocaleDateString("sv-SE");
    return m.title.trim().toLowerCase() === c.name.trim().toLowerCase() && d >= c.start! && d <= end;
  });
}

/** Påminnelser till startsidan: sista anmälningsdag närmar sig, eller anmäld men inte betald. */
export function cupReminders(cups: OtherCup[]) {
  const t = today();
  const out: { cup: OtherCup; text: string; urgent: boolean }[] = [];
  for (const c of cups) {
    if (c.status === "Intresse" && c.deadline && c.deadline >= t && daysTo(c.deadline) <= 30) {
      const n = daysTo(c.deadline);
      out.push({ cup: c, text: `Sista anmälan ${inDays(n)}`, urgent: n <= 7 });
    } else if (going(c) && !c.paid && (!c.start || c.start >= t)) {
      out.push({ cup: c, text: "Anmäld men inte betald", urgent: !!c.start && daysTo(c.start) <= 14 });
    }
  }
  return out.sort((a, b) => Number(b.urgent) - Number(a.urgent) || (a.cup.deadline ?? a.cup.start ?? "").localeCompare(b.cup.deadline ?? b.cup.start ?? ""));
}

