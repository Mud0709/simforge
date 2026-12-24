import { readingText } from "@/lib/workspace/readings";

/** A number of the run as the page's key numbers write it: "9.81 m/s". */
export const say = (value: number, unit = "") => readingText({ label: "", value, unit });
