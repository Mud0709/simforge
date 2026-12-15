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

const steady = (amplitude: number) => ({
  amplitude,
  phase_lag: 1,
  peak_angular_frequency: null,
  peak_amplitude: null,
});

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

  it("undamped but driven: beats, unbounded growth only at resonance; no steady state", () => {
    const s = oscillatorSentence(response({ regime: "undamped", damped_period: 1.25664 }, null, 1));
    expect(s).toMatch(/one every 1\.26 s\) never dies away/);
    expect(s).toMatch(/grows without limit only when the drive matches the natural frequency/);
    expect(s).not.toMatch(/steady/);
  });

  it("critically damped, undriven: may cross equilibrium once, so no 'never passes' claim", () => {
    // x = (x0 + (v0 + γx0)t)e^(−γt) has one zero crossing when v0 < −γx0 (x0 > 0).
    const s = oscillatorSentence(response({ regime: "critically_damped", damping_rate: 5 }));
    expect(s).toBe(
      "Critically damped: it settles back without oscillating (it can pass equilibrium at most once).",
    );
  });

  it("overdamped: slower mode time constant (γ + β)/ω₀² = 1/(γ − β) (γ = 5, β = 3, ω₀ = 4 → 0.5 s)", () => {
    // ω₀² = γ² − β² = 25 − 9 = 16; (γ + β)/ω₀² = 8/16 = 0.5 s = 1/(5 − 3).
    const s = oscillatorSentence(
      response({
        regime: "overdamped",
        damping_rate: 5,
        overdamped_rate: 3,
        natural_angular_frequency: 4,
      }),
    );
    expect(s).toBe(
      "Overdamped: it settles back without oscillating (it can pass equilibrium at most once). " +
        "Its slower decay mode shrinks by a factor of e every 0.5 s.",
    );
  });

  it("overdamped with γ ≫ ω₀ keeps 3 significant figures (no cancellation)", () => {
    // γ = 1e4, ω₀ = 1e-3: β = √(γ² − ω₀²); γ − β ≈ ω₀²/2γ = 5e-11, so τ = 2γ/ω₀² = 2e10 s.
    const g = 1e4;
    const w0 = 1e-3;
    const s = oscillatorSentence(
      response({
        regime: "overdamped",
        damping_rate: g,
        overdamped_rate: Math.sqrt(g * g - w0 * w0),
        natural_angular_frequency: w0,
      }),
    );
    expect(s).toMatch(/every 2e10 s\.$/);
  });

  it("underdamped and driven: natural swing dies away, steady amplitude at the drive's frequency", () => {
    const s = oscillatorSentence(
      response(
        { regime: "underdamped", damping_rate: 0.25, damped_period: 1.2582 },
        steady(0.0412345),
        1,
      ),
    );
    expect(s).toBe(
      "Underdamped and driven: its natural swing (one every 1.26 s) halves in size every 2.77 s " +
        "and dies away, leaving a steady swing of amplitude 0.0412 m at the drive's frequency.",
    );
  });

  it.each(["critically_damped", "overdamped"] as const)(
    "%s and driven: no return to equilibrium is claimed",
    (regime) => {
      const s = oscillatorSentence(
        response(
          { regime, damping_rate: 5, overdamped_rate: 3, natural_angular_frequency: 4 },
          steady(0.002),
          1,
        ),
      );
      expect(s).toMatch(/start-up motion dies away without oscillating/);
      expect(s).toMatch(/steady swing of amplitude 0\.002 m at the drive's frequency\.$/);
      expect(s).not.toMatch(/settles back|equilibrium/);
    },
  );

  it("a drive at 0 rad/s is a constant push: a shifted rest position, not a swing", () => {
    // F0 = 1 N, k = 25 N/m, ω = 0: the steady state is the static shift F0/k = 0.04 m.
    const r = response(
      { regime: "underdamped", damping_rate: 0.25, damped_period: 1.2582 },
      steady(0.04),
      1,
    );
    (r.parameters as { drive_angular_frequency?: number }).drive_angular_frequency = 0;
    const s = oscillatorSentence(r);
    expect(s).toMatch(/at rest 0\.04 m from its old rest position/);
    expect(s).not.toMatch(/swing of amplitude/);
  });
});
