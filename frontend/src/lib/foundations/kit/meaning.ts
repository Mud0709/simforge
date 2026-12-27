/** What each number of a kit module's result is, with its unit, from the server's own contract. */
import openapi from "@/lib/api/openapi.json" with { type: "json" };

interface Schema {
  $ref?: string;
  description?: string;
  properties?: Record<string, Schema>;
  items?: Schema;
  anyOf?: Schema[];
}
const SCHEMAS = openapi.components.schemas as unknown as Record<string, Schema>;

/** The schema itself: a reference followed, and the part of "this or null" that isn't null. */
function real(s: Schema | undefined): Schema | undefined {
  if (s?.anyOf) return real(s.anyOf.find((a) => a.$ref || a.properties || a.items) ?? s.anyOf[0]);
  return s?.$ref ? SCHEMAS[s.$ref.split("/").at(-1)!] : s;
}

/** "In 10⁶ m/s." for `electrons.speed` of a run of this model; "" where the contract is silent. */
export function meaning(modelId: string, path: string): string {
  const name = modelId.split(".").at(-1)!.replaceAll("_", "").toLowerCase();
  const response = Object.entries(SCHEMAS).find(([key, s]) => {
    const own = key.toLowerCase();
    return (
      s.properties?.result &&
      s.properties.lines &&
      (own === `${name}response` || own === `foundations${name}response`)
    );
  })?.[1];
  let at = response?.properties?.result;
  let said = "";
  for (const part of path.split(".")) {
    const here = real(at);
    at = /^\d+$/.test(part) ? here?.items : here?.properties?.[part];
    said = at?.description ?? said;
  }
  return at ? said : "";
}
