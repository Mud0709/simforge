/**
 * A link that carries a page's settings in its address, so it opens the same setup in anyone's
 * browser. Nothing is stored: `?setup=` holds the model and its inputs, as a run record names them.
 * An address can be typed by anyone, so what it holds only fills in the form. The page's own checks
 * and the server's then treat it like typed settings, and nothing runs until the reader presses Run.
 */
import type { ModelResponse } from "@/lib/api/client";
import { type Fields, inputFields } from "@/lib/reference/compare";
import { canComeBack } from "@/lib/runs/keptRun";
import { PAGES } from "@/lib/runs/pages";

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
export interface Setup {
  model: string;
  inputs: Record<string, unknown>;
}

/** Longer than any page needs; a browser or a chat app may cut a longer address. */
export const MAX_LINK = 6000;
const LIMITS = { depth: 6, items: 200, text: 60 };
const SAFE_KEY = /^[a-z][a-z0-9_]*$/i;
const UNSAFE = new Set(["constructor", "prototype"]);

/** Only plain data of a modest size: finite numbers, short texts, lists and records. */
function isPlain(v: unknown, depth = 0): v is Json {
  if (v === null || typeof v === "boolean") return true;
  if (typeof v === "number") return Number.isFinite(v);
  if (typeof v === "string") return v.length <= LIMITS.text;
  if (depth >= LIMITS.depth || typeof v !== "object") return false;
  const items = Array.isArray(v) ? v : Object.values(v);
  if (items.length > LIMITS.items) return false;
  if (!Array.isArray(v) && !Object.keys(v).every((k) => SAFE_KEY.test(k) && !UNSAFE.has(k)))
    return false;
  return items.every((item) => isPlain(item, depth + 1));
}

/** The record that `flatten` flattened: "setup.u" becomes u inside setup. */
export function unflatten(fields: Fields): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [path, value] of Object.entries(fields)) {
    const keys = path.split(".");
    let at = out;
    for (const key of keys.slice(0, -1)) at = (at[key] ??= {}) as Record<string, unknown>;
    at[keys.at(-1)!] = value;
  }
  return out;
}

const toUrl = (text: string) =>
  btoa(text).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

export function writeSetup({ model, inputs }: Setup): string {
  // Bytes first: btoa takes no character past 255.
  const bytes = new TextEncoder().encode(JSON.stringify([model, inputs]));
  return toUrl(String.fromCharCode(...bytes));
}

/** What an address holds, or null when it is damaged, too long or anything but plain settings. */
export function readSetup(text: string): Setup | null {
  if (text.length > MAX_LINK) return null;
  try {
    const raw = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    const value: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!Array.isArray(value) || value.length !== 2) return null;
    const [model, inputs] = value as [unknown, unknown];
    if (typeof model !== "string" || !Object.hasOwn(PAGES, model)) return null;
    if (!canComeBack(model)) return null; // it also needs a table, which no address can hold
    if (typeof inputs !== "object" || inputs === null || Array.isArray(inputs)) return null;
    return isPlain(inputs) ? { model, inputs: inputs as Record<string, unknown> } : null;
  } catch {
    return null;
  }
}

/** The path that opens these settings, or null when they are too long for an address. */
export function setupPath(setup: Setup): string | null {
  const page = (PAGES as Record<string, string>)[setup.model];
  const text = writeSetup(setup);
  return page && text.length <= MAX_LINK && readSetup(text) ? `${page}?setup=${text}` : null;
}

/** The same for the settings of a run on screen. */
export function runPath(run: ModelResponse): string | null {
  const inputs = unflatten(inputFields(run));
  return Object.keys(inputs).length > 0 ? setupPath({ model: run.model.id, inputs }) : null;
}

let filledAt: string | null = null;
/** Call just before a link's settings go into the form. */
export const linkFills = () => void (filledAt = window.location.href);
/** Whether the settings in this address are already in the form, so it no longer holds the defaults. */
export const linkFilled = () => filledAt !== null && filledAt === window.location.href;
