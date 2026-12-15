import type { OscillatorResponse } from "@/lib/api/client";

import { oscillatorSentence as raw } from "./OscillatorResults";

// A number and its unit are joined by a no-break space; compare with ordinary spaces.
const oscillatorSentence = (r: OscillatorResponse) => {
  const s = raw(r);
  expect(s).not.toMatch(/\d (s|m)\b/);
  return s.replaceAll("\u00a0", " ");
};

// Hand-computed cases (m = 1 kg throughout). The sentence must use the response's formulas:
// half-life of the free swing ln 2 / γ, and for an overdamped run 1 / (γ − β).
type Derived = OscillatorResponse["derived"];
function response(
  derived: Partial<Derived>,
  steady: OscillatorResponse["steady_state"] = null,
  drive = 0,
): OscillatorResponse {
  return {
    derived: { regime: "underdamped", damping_rate: 0, ...derived } as Derived,
    steady_state: steady,
    parameters: { drive_amplitude: drive },
  } as unknown as OscillatorResponse;
}

describe("oscillatorSentence", () => {
  it("underdamped: period and half-life of the swing (k = 25 N/m, b = 0.5 kg/s)", () => {
    // γ = b/2m = 0.25 1/s; ω_d = √(25 − 0.0625) = 4.99375 rad/s; T_d = 2π/ω_d = 1.25820 s;
    // ln 2 / γ = 2.77259 s.
    const s = oscillatorSentence(
      response({ regime: "underdamped", damping_rate: 0.25, damped_period: 1.2582 }),
    );
    expect(s).toBe(
      "Underdamped: one swing takes 1.26 s, and the swing halves in size every 2.77 s.",
    );
  });

  it("undamped, undriven: the size never changes (T = 2π/5 = 1.25664 s)", () => {
    const s = oscillatorSentence(response({ regime: "undamped", damped_period: 1.25664 }));
    expect(s).toBe("No damping: one swing takes 1.26 s, and its size never changes.");
  });

  it("undamped but driven: no steady state is claimed", () => {
    const s = oscillatorSentence(response({ regime: "undamped", damped_period: 1.25664 }, null, 1));
    expect(s).toMatch(/never settles to a steady size/);
    expect(s).not.toMatch(/never changes/);
  });

  it("critically damped: no overshoot", () => {
    const s = oscillatorSentence(response({ regime: "critically_damped", damping_rate: 5 }));
    expect(s).toBe("Critically damped: it returns to equilibrium without swinging past it.");
  });

  it("overdamped: the slow part's time constant 1/(γ − β) (γ = 5, β = 3 → 0.5 s)", () => {
    const s = oscillatorSentence(
      response({ regime: "overdamped", damping_rate: 5, overdamped_rate: 3 }),
    );
    expect(s).toMatch(/every 0\.5 s once the fast part has gone\.$/);
  });

  it("driven and damped: the starting swing dies away and the steady amplitude is given", () => {
    const steady = {
      amplitude: 0.0412345,
      phase_lag: 1,
      peak_angular_frequency: null,
      peak_amplitude: null,
    };
    const s = oscillatorSentence(
      response({ regime: "underdamped", damping_rate: 0.25, damped_period: 1.2582 }, steady, 1),
    );
    expect(s).toBe(
      "Underdamped: one swing takes 1.26 s, and the starting swing halves in size every 2.77 s. " +
        "The drive then holds it in a steady swing of amplitude 0.0412 m.",
    );
  });
});
