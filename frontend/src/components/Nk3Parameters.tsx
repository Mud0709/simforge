"use client";

import type { ReactNode } from "react";

import type { Nk3Parameters } from "@/lib/api/client";
import { NK3_FIELDS } from "@/lib/economy/nk3Fields";
import { MoreSettings } from "./Workspace";
import { type FieldsAsText, useFields } from "./useFields";

const FIELDS = NK3_FIELDS.filter((f) => f.name !== "horizon");

/**
 * The New Keynesian economy and policy rule, as the settings of a page that studies the model
 * (impulse responses, Monte Carlo, sensitivity) rather than running it once.
 */
export function useNk3Parameters(): {
  parameters: Nk3Parameters;
  settings: ReactNode;
  /** Fills the settings from a reopened run. */
  load: (stored: Record<string, number>) => void;
  /** The settings as a lesson needs them. */
  asText: FieldsAsText;
} {
  const { values, inputs, valid, load, asText } = useFields(FIELDS);
  // With a field out of range nothing is a number, so the page refuses to send it.
  const num = (name: string) => (valid ? Number(values[name]) : Number.NaN);
  return {
    parameters: {
      a: num("a"),
      kappa: num("kappa"),
      phi_pi: num("phi_pi"),
      phi_x: num("phi_x"),
      beta: num("beta"),
    },
    settings: (
      <MoreSettings title="Economy and policy rule" invalid={!valid}>
        {inputs}
      </MoreSettings>
    ),
    load,
    asText,
  };
}
