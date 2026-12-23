import type { DragComparisonResponse } from "@/lib/api/client";
import { num } from "@/lib/workspace/answers/words";

type Air = DragComparisonResponse["flights"][number]["air"];

/** The three kinds of air, with one colour each in the picture and on every graph. */
export const AIR: Record<Air, { name: string; colour: string }> = {
  none: { name: "No air", colour: "#64748b" },
  linear: { name: "Drag grows with speed", colour: "#e4570f" },
  quadratic: { name: "Drag grows with speed squared", colour: "#2563eb" },
};

export const metres = (v: number) => `${num(v)} m`;

/** The flight of one kind of air. */
export const flight = (r: DragComparisonResponse, air: Air) =>
  r.flights.find((f) => f.air === air)!;
