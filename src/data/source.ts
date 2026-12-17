import type { Callup, Match, Opponent, Player } from "../types";

/** Allt appen behöver från datakällan. Två implementationer: testdata och SharePoint via Graph. */
export interface DataSource {
  readonly kind: "mock" | "sharepoint";
  listPlayers(): Promise<Player[]>;
  savePlayer(p: Player): Promise<Player>;
  listMatches(): Promise<Match[]>;
  /** Sparar matchen. Id:t kan ändras (i SharePoint är id = motståndare + datum). */
  saveMatch(m: Match): Promise<Match>;
  listOpponents(): Promise<Opponent[]>;
  /** Om listan kan spara vilket lag spelaren är uttagen i (kolumnen "Lag" i Matcher). */
  canSaveTeams(): Promise<boolean>;
  listCallups(matchId: string): Promise<Callup[]>;
  /** Ersätter hela uppställningen för en match (lagbygget sparas som en helhet). */
  saveCallups(matchId: string, callups: Omit<Callup, "id">[]): Promise<Callup[]>;
}
