import { useMockData } from "../config";
import { graphSource } from "./graph";
import { mockSource } from "./mock";
import type { DataSource } from "./source";

export const data: DataSource = useMockData ? mockSource : graphSource;
export type { DataSource };
