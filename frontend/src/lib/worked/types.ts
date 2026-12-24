import type { ModelId, ResponseOf } from "@/lib/api/models";

/** Prints a number of the run inside a line of arithmetic, with as many figures as it needs. */
export type Print = (v: number) => string;

/** One formula with this run's numbers in it. */
export interface Formula {
  /** What it finds: "Friction while it slides". */
  finds: string;
  /** The formula in symbols, starting with the one it finds: "F = μd N". */
  formula: string;
  /** The same with this run's numbers. */
  numbers: (n: Print) => string;
  /** The answer, read from the run and never worked out here. */
  value: number;
  unit?: string;
  /** What the symbols stand for, where the page doesn't already say. */
  where?: string;
}

/** The main formula of each IB page (one to three lines), for the run on screen. */
export type Formulas = { [K in ModelId]?: (r: ResponseOf[K]) => Formula[] };
