import type { Callup, Match, Player } from "../types";

/** Allt appen behöver från datakällan. Två implementationer: testdata och SharePoint via Graph. */
export interface DataSource {
  readonly kind: "mock" | "sharepoint";
  listPlayers(): Promise<Player[]>;
  savePlayer(p: Player): Promise<Player>;
  listMatches(): Promise<Match[]>;
  saveMatch(m: Match): Promise<Match>;
  listCallups(matchId: string): Promise<Callup[]>;
  /** Ersätter hela uppställningen för en match (lagbygget sparas som en helhet). */
  saveCallups(matchId: string, callups: Omit<Callup, "id">[]): Promise<Callup[]>;
}
