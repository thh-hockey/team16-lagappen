import { createContext, useContext } from "react";
import type { Player } from "./types";

/**
 * Roller styrs av approller i app-registreringen i Entra (Approller → Isledare, Ledare, Foralder) som tilldelas
 * personer eller grupper under Företagsprogram → Användare och grupper. Rollen följer med i inloggningen.
 * - Isledare: ser och ändrar allt, även spelarnas nivåer.
 * - Ledare:   ser och ändrar allt utom nivåerna (som inte visas alls).
 * - Förälder: ser spelare, matcher och lagindelningar – inga nivåer, kontrakt eller kontaktuppgifter, ändrar inget.
 * Den som saknar roll räknas som förälder.
 * Approllen Admin kommer utöver de andra och ger bara sidan Admin (skapa listor och kolumner i SharePoint).
 * OBS: Nivåerna döljs i appen. Den som har läsrätt till spelarlistan i SharePoint kan fortfarande se dem där.
 */
export type Role = "isledare" | "ledare" | "foralder";

export const ROLE_LABEL: Record<Role, string> = { isledare: "Isledare", ledare: "Ledare", foralder: "Förälder" };

export interface Perms {
  role: Role;
  /** Se och ändra nivåer (skills). */
  levels: boolean;
  /** Ändra spelare, matcher och uttagningar. */
  edit: boolean;
  /** Kontrakt, tröjor, vårdnadshavare, statistik. */
  private: boolean;
  /** Sidan Admin (approllen Admin). */
  admin: boolean;
}

export const permsFor = (role: Role, admin = false): Perms => ({
  role,
  admin,
  levels: role === "isledare",
  edit: role !== "foralder",
  private: role !== "foralder",
});

/** Approllernas värden i token ("Isledare", "Ledare", "Foralder") → appens roll. Högsta rollen vinner. */
export function roleFromClaims(roles: unknown): Role {
  const r = (Array.isArray(roles) ? roles : []).map((x) => String(x).toLowerCase());
  if (r.some((x) => x === "isledare" || x === "tranare" || x === "tränare")) return "isledare";
  if (r.includes("ledare")) return "ledare";
  return "foralder";
}

/** Har den inloggade approllen Admin? */
export const adminFromClaims = (roles: unknown) => (Array.isArray(roles) ? roles : []).some((x) => String(x).toLowerCase() === "admin");

/** Tar bort det rollen inte får se redan när datan laddas, så att det inte kan synas någonstans i appen. */
export function redact(players: Player[], p: Perms): Player[] {
  return players.map((pl) => ({
    ...pl,
    ...(p.levels ? {} : { level: undefined, levels: undefined }),
    ...(p.private ? {} : { contract: undefined, guardianEmails: [], jerseyHandedOut: undefined }),
  }));
}

export const PermsContext = createContext<Perms>(permsFor("foralder"));
export const usePerms = () => useContext(PermsContext);
