import type { SequenceBatch, ValidSequence } from "../../api/sequences";
import type { OrfPages } from "../results/annotations";

export type SequenceSession = {
  batch: SequenceBatch;
  source: string;
  selectedIndex: number;
  orfRuns?: Record<number, { record: ValidSequence; pages: OrfPages }>;
};
