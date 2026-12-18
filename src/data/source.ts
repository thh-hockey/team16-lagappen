import type { ListStatus } from "../listSetup";
import type { Callup, CupClub, FieldValues, ListColumn, Match, Opponent, OtherCup, Player, Presence } from "../types";

/** Listan finns inte i SharePoint än. */
export class ListMissingError extends Error {
  list: string;
  constructor(list: string) { super(`Listan "${list}" finns inte på SharePoint-webbplatsen.`); this.name = "ListMissingError"; this.list = list; }
}

/** Allt appen behöver från datakällan. Två implementationer: testdata och SharePoint via Graph. */
export interface DataSource {
  readonly kind: "mock" | "sharepoint";
  /** Admin: vilka listor och kolumner som saknas (se listSetup.ts). */
  setupStatus(): Promise<ListStatus[]>;
  /** Admin: skapar listan, eller de kolumner som saknas i den. */
  setupList(name: string): Promise<void>;
  listPlayers(): Promise<Player[]>;
  savePlayer(p: Player): Promise<Player>;
  /** Spelarlistans redigerbara kolumner (från listans kolumndefinitioner). */
  playerColumns(): Promise<ListColumn[]>;
  /** En spelares alla kolumnvärden, för redigering. */
  getPlayerFields(id: string): Promise<FieldValues>;
  /** Sparar ändrade kolumner. id "new" skapar en ny spelare. Returnerar id:t. */
  savePlayerFields(id: string, fields: FieldValues): Promise<string>;
  /** Skriver kolumnvärden som de är (internt kolumnnamn → värde), t.ex. vid signering av kontraktet. */
  updatePlayerRaw(id: string, fields: Record<string, unknown>): Promise<void>;
  listMatches(): Promise<Match[]>;
  /** Sparar matchen. Id:t kan ändras (i SharePoint är id = motståndare + datum). */
  saveMatch(m: Match): Promise<Match>;
  listOpponents(): Promise<Opponent[]>;
  /** Vår cup: anmälda föreningar. */
  listCupClubs(): Promise<CupClub[]>;
  /** Valen i listan för antal lag och nivå. */
  cupChoices(): Promise<{ teamCount: string[]; level: string[] }>;
  /** Sparar ändrade fält för en förening (id "new" = ny). */
  saveCupClub(id: string, changes: Partial<CupClub>): Promise<string>;
  deleteCupClub(id: string): Promise<void>;
  /** Vilka tillagda kolumner som finns i Matcher: Lag (lagindelning och nivå) och Typ (matchtyp). */
  /** Andra cuper (listan "Cuper"). Kastar ListMissingError om listan inte finns. */
  listCups(): Promise<OtherCup[]>;
  /** Sparar en cup ("new" = ny) och returnerar id. */
  saveCup(c: OtherCup): Promise<string>;
  deleteCup(id: string): Promise<void>;
  /** Talar om att den inloggade har appen öppen (uppdaterar sin rad i "Närvaro"). */
  heartbeat(): Promise<void>;
  /** Alla rader i "Närvaro" – vem som är aktiv avgörs av lastSeen. Kastar ListMissingError om listan saknas. */
  listPresence(): Promise<Presence[]>;
  /** Profilbild (objekt-URL) för en användare i Entra, eller undefined om bild saknas. */
  userPhoto(userId: string): Promise<string | undefined>;
  matchColumns(): Promise<{ team: boolean; kind: boolean }>;
  listCallups(matchId: string): Promise<Callup[]>;
  /** Alla rader i Matcher – underlag för statistiken (kallad, spelat, tackat nej). */
  listAllCallups(): Promise<Callup[]>;
  /** Ersätter hela uppställningen för en match (lagbygget sparas som en helhet). */
  saveCallups(match: Match, callups: Omit<Callup, "id">[]): Promise<Callup[]>;
}
