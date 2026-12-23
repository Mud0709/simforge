import openapi from "@/lib/api/openapi.json";

// The server's limits, read from the API contract so the two cannot disagree.
const LIMITS = openapi.components.schemas.RunLabels.properties as {
  name: { anyOf: { maxLength?: number }[] };
  note: { anyOf: { maxLength?: number }[] };
};
const maxLength = (field: { anyOf: { maxLength?: number }[] }) =>
  field.anyOf.find((t) => t.maxLength !== undefined)?.maxLength;

export const NAME_MAX = maxLength(LIMITS.name);
export const NOTE_MAX = maxLength(LIMITS.note);
