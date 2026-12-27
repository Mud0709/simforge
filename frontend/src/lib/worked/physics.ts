/** The main formulas of the IB Physics pages, with the numbers of the run on screen. */
import { raised } from "./arithmetic";
import type { Formula, Formulas } from "./types";

const G = 6.6743e-11;
const SIGNS = "Forward is positive.";

export const physics: Formulas = {
  "physics.foundations.kinematics": ({ line, projectile: p, setup }) => {
    if (line && setup.kind === "line") {
      const [u, a, t] = [setup.u!, setup.a!, setup.duration!];
      return [
        {
          finds: "Final velocity",
          formula: "v = u + at",
          numbers: (n) => `${n(u)} + ${n(a)} × ${n(t)}`,
          value: line.v_end,
          unit: "m/s",
        },
        {
          finds: "Displacement",
          formula: "s = ut + ½at²",
          numbers: (n) => `${n(u)} × ${n(t)} + 0.5 × ${n(a)} × ${n(t)}²`,
          value: line.s_end,
          unit: "m",
        },
      ];
    }
    if (!p || setup.kind !== "projectile") return [];
    const [v, angle, g, h] = [setup.speed!, setup.angle_deg!, setup.g!, setup.height!];
    const air = p.drag_range != null ? ", with no air" : "";
    return [
      {
        finds: "Vertical part of the launch velocity",
        formula: "u_y = u sin θ",
        numbers: (n) => `${n(v)} × sin(${n(angle)}°)`,
        value: p.uy,
        unit: "m/s",
      },
      {
        finds: `Time of flight${air}`,
        formula: h === 0 ? "t = 2u_y ÷ g" : "t = (u_y + √(u_y² + 2gh)) ÷ g",
        numbers: (n) =>
          h === 0
            ? `2 × ${n(p.uy)} ÷ ${n(g)}`
            : `(${n(p.uy)} + √(${n(p.uy)}² + 2 × ${n(g)} × ${n(h)})) ÷ ${n(g)}`,
        value: p.time_of_flight,
        unit: "s",
      },
      {
        finds: `Range${air}`,
        formula: "R = u cos θ × t",
        numbers: (n) => `${n(v)} × cos(${n(angle)}°) × ${n(p.time_of_flight)}`,
        value: p.range,
        unit: "m",
      },
    ];
  },

  "physics.foundations.shm": ({ setup, shm: s }) => {
    const spring = setup.kind === "spring";
    return [
      spring
        ? {
            finds: "Period",
            formula: "T = 2π√(m ÷ k)",
            numbers: (n) => `2 × π × √(${n(setup.m!)} ÷ ${n(setup.k!)})`,
            value: s.period,
            unit: "s",
          }
        : {
            finds: "Period, for a small swing",
            formula: "T = 2π√(l ÷ g)",
            numbers: (n) =>
              "length" in setup ? `2 × π × √(${n(setup.length!)} ÷ ${n(setup.g!)})` : "0",
            value: s.period,
            unit: "s",
          },
      {
        finds: "Largest speed (HL)",
        formula: "vmax = ωx₀, with ω = 2π ÷ T",
        numbers: (n) => `2 × π ÷ ${n(s.period)} × ${n(s.amplitude)}`,
        value: s.max_speed,
        unit: "m/s",
        where: "x₀ is the amplitude, the furthest it gets from the middle.",
      },
    ];
  },

  "physics.foundations.gravity": ({ orbit: o, line: l, setup }) => {
    if (o && setup.kind === "circular_orbit") {
      const [M, r] = [setup.big_m!, setup.r!];
      return [
        {
          finds: "Field strength at the orbit",
          formula: "g = GM ÷ r²",
          numbers: (n) => `${n(G)} × ${n(M)} ÷ ${n(r)}²`,
          value: o.g_orbit,
          unit: "N/kg",
          where: "r is measured from the centre of the planet, not from its surface.",
        },
        {
          finds: "Orbital speed (HL)",
          formula: "v = √(GM ÷ r)",
          numbers: (n) => `√(${n(G)} × ${n(M)} ÷ ${n(r)})`,
          value: o.speed,
          unit: "m/s",
        },
        {
          finds: "Period",
          formula: "T = 2πr ÷ v",
          numbers: (n) => `2 × π × ${n(r)} ÷ ${n(o.speed)} ÷ 3600`,
          value: o.period / 3600,
          unit: "hours",
          where: "Dividing by 3600 turns seconds into hours.",
        },
      ];
    }
    if (!l || setup.kind !== "field_on_line") return [];
    const [m1, m2, d, r1] = [setup.m1!, setup.m2!, setup.d!, setup.r1!];
    return [
      {
        finds: "Where the two pulls cancel, from body 1",
        formula: "Gm₁ ÷ x² = Gm₂ ÷ (d − x)², so x = d ÷ (1 + √(m₂ ÷ m₁))",
        numbers: (n) => `${n(d)} ÷ (1 + √(${n(m2)} ÷ ${n(m1)}))`,
        value: l.null_point,
        unit: "m",
        where: "d is the distance between the two centres.",
      },
      {
        finds: "Field at body 1's surface",
        formula: "g = Gm₁ ÷ r₁²",
        numbers: (n) => `${n(G)} × ${n(m1)} ÷ ${n(r1)}²`,
        // The run's own field at the surface also has body 2's pull in it, and a direction.
        value: (G * m1) / r1 ** 2,
        unit: "N/kg",
        where: "This is body 1 on its own, without body 2's pull.",
      },
    ];
  },

  "physics.foundations.collisions": ({ bodies, setup, p_after, impulse_magnitude, ...r }) => {
    const [one, two] = bodies;
    if (!one || !two) return [];
    const flat = setup.kind === "collision_2d";
    return [
      {
        finds: `Total momentum after${flat ? ", along x" : ""}`,
        formula: "p = m₁v₁ + m₂v₂",
        numbers: (n) => `${n(one.mass)} × ${n(one.v[0]!)} + ${n(two.mass)} × ${n(two.v[0]!)}`,
        value: p_after[0]!,
        unit: "kg m/s",
        where: `It is the same before. ${flat ? "" : SIGNS}`.trim(),
      },
      ...(flat
        ? []
        : [
            {
              finds: "Impulse on body 2",
              formula: "J = m₂(v₂ − u₂)",
              numbers: (n) => `${n(two.mass)} × (${n(two.v[0]!)} − ${n(two.u[0]!)})`,
              value: two.impulse[0]!,
              unit: "N s",
            } satisfies Formula,
          ]),
      {
        finds: "Average force",
        formula: "F = J ÷ Δt",
        numbers: (n) => `${n(impulse_magnitude)} ÷ ${n(r.contact_time)}`,
        value: r.pulse.average_force,
        unit: "N",
        where: "J is the size of the impulse on either body, and Δt is the contact time.",
      },
    ];
  },

  "physics.foundations.decay": ({ decay: d, parameters: p }) => [
    {
      finds: "Decay constant",
      formula: "λ = ln 2 ÷ T½",
      numbers: (n) => `ln(2) ÷ ${n(p.half_life!)}`,
      value: d.decay_constant,
      where: "The chance that one nucleus decays in one unit of time, when that time is short.",
    },
    ...(Number.isInteger(p.half_lives)
      ? [
          {
            finds: `Expected number left after ${p.half_lives} half-lives`,
            formula: "N = N₀ × (½)ⁿ",
            numbers: (n) => `${n(p.n0!)} × 0.5${raised(p.half_lives!)}`,
            value: d.expected_final,
          } satisfies Formula,
        ]
      : []),
  ],

  "physics.foundations.uncertainty": ({ parameters: p, result: u }) => {
    const share = u.ib_fractional;
    const [a, da, b, db] = [p.a!, p.delta_a!, p.b!, p.delta_b!];
    if (p.operation === "add" || p.operation === "subtract")
      return [
        {
          finds: "Uncertainty of the result",
          formula: "Δy = Δa + Δb",
          numbers: (n) => `${n(da)} + ${n(db)}`,
          value: u.ib_absolute,
          where: "The uncertainties add, even when the values are subtracted.",
        },
      ];
    // The result is 0, so it has no percentage uncertainty.
    if (share === null) return [];
    if (p.operation === "power") {
      const size = Math.abs(p.exponent!);
      return [
        {
          finds: "Percentage uncertainty of the result",
          formula: "Δy ÷ y = |n| × (Δa ÷ a)",
          numbers: (n) => `${n(size)} × ${n(da)} ÷ ${n(Math.abs(a))} × 100`,
          value: share * 100,
          unit: "%",
        },
      ];
    }
    return [
      {
        finds: "Percentage uncertainty of the result",
        formula: "Δy ÷ y = Δa ÷ a + Δb ÷ b",
        numbers: (n) => `(${n(da)} ÷ ${n(Math.abs(a))} + ${n(db)} ÷ ${n(Math.abs(b))}) × 100`,
        value: share * 100,
        unit: "%",
      },
      {
        finds: "Uncertainty of the result",
        formula: "Δy = y × (Δy ÷ y)",
        numbers: (n) => `${n(Math.abs(u.value))} × ${n(share)}`,
        value: u.ib_absolute,
      },
    ];
  },

  "physics.foundations.graphing": ({ result: g }) => {
    const [max, min] = [g.max_line, g.min_line];
    if (!max || !min) return [];
    return [
      {
        finds: "Uncertainty of the gradient",
        formula: "Δm = (mmax − mmin) ÷ 2",
        numbers: (n) => `(${n(max.gradient)} − ${n(min.gradient)}) ÷ 2`,
        value: g.gradient_uncertainty!,
        where: "mmax and mmin are the steepest and shallowest lines that pass through every bar.",
      },
    ];
  },

  "physics.foundations.slope": ({ parameters: p, result: r }) => {
    const sliding = r.state !== "rests";
    const weight = (n: (v: number) => string) => `${n(p.mass!)} × ${n(p.gravity!)}`;
    const lift = p.push! > 0 && p.push_angle! > 0;
    return [
      {
        finds: "Pull of the weight down the slope",
        formula: "F = mg sin θ",
        numbers: (n) => `${weight(n)} × sin(${n(p.slope_angle!)}°)`,
        value: r.weight_down_slope,
        unit: "N",
      },
      {
        finds: sliding ? "Friction while it slides" : "The most static friction can hold",
        formula: `F = ${sliding ? "μd" : "μs"} N, with N = mg cos θ${lift ? " − P sin α" : ""}`,
        numbers: (n) => {
          const normal = `${weight(n)} × cos(${n(p.slope_angle!)}°)`;
          return (
            `${n(sliding ? p.dynamic_friction! : p.static_friction!)} × ` +
            (lift ? `(${normal} − ${n(p.push!)} × sin(${n(p.push_angle!)}°))` : normal)
          );
        },
        value: sliding ? Math.abs(r.friction) : r.friction_limit,
        unit: "N",
        where: lift ? "P is the push and α its angle above the slope." : undefined,
      },
      ...(sliding
        ? [
            {
              finds: "Acceleration",
              formula: "a = F ÷ m",
              numbers: (n) => `${n(r.net_force)} ÷ ${n(p.mass!)}`,
              value: r.acceleration,
              unit: "m/s²",
              where: "F is the net force. Up the slope is positive.",
            } satisfies Formula,
          ]
        : []),
    ];
  },

  "physics.foundations.energy": ({ parameters: p, result: { track: t, motor: m } }) => {
    if (m)
      return [
        {
          finds: "Useful energy",
          formula: "Ep = mgh",
          numbers: (n) => `${n(p.mass!)} × ${n(p.gravity!)} × ${n(p.height!)}`,
          value: m.useful_energy,
          unit: "J",
        },
        {
          finds: "Efficiency",
          formula: "η = useful energy ÷ (power in × time)",
          numbers: (n) => `${n(m.useful_energy)} ÷ (${n(p.input_power!)} × ${n(p.time!)}) × 100`,
          value: m.efficiency * 100,
          unit: "%",
        },
      ];
    if (!t || t.outcome === "never_starts") return [];
    const start: Formula = {
      finds: "Energy at the start",
      formula: p.start_speed! > 0 ? "E = mgh + ½mu²" : "E = mgh",
      numbers: (n) =>
        `${n(p.mass!)} × ${n(p.gravity!)} × ${n(p.height!)}` +
        (p.start_speed! > 0 ? ` + 0.5 × ${n(p.mass!)} × ${n(p.start_speed!)}²` : ""),
      value: t.start_energy,
      unit: "J",
    };
    const lost: Formula = {
      finds: "Turned into heat and sound",
      formula: "W = Fs",
      numbers: (n) => `${n(p.resistance!)} × ${n(t.path_length)}`,
      value: t.thermal,
      unit: "J",
      where: "F is the resistive force and s the distance along the track.",
    };
    if (t.outcome === "stops") return [start, lost];
    return [
      start,
      ...(p.resistance! > 0 ? [lost] : []),
      {
        finds: "Speed at the end",
        formula: "½mv² = Ek, so v = √(2Ek ÷ m)",
        numbers: (n) =>
          `√(2 × (${n(t.start_energy)}${p.resistance! > 0 ? ` − ${n(t.thermal)}` : ""}) ÷ ${n(p.mass!)})`,
        value: t.end_speed,
        unit: "m/s",
      },
    ];
  },

  "physics.foundations.standing_waves": ({ parameters: p, result: r }) => {
    const closed = p.medium === "closed_pipe";
    return [
      {
        finds: "Wavelength",
        formula: closed ? "λ = 4L ÷ n" : "λ = 2L ÷ n",
        numbers: (n) => `${closed ? 4 : 2} × ${n(p.length!)} ÷ ${n(p.harmonic!)}`,
        value: r.wavelength,
        unit: "m",
        where: "n is the harmonic number.",
      },
      {
        finds: "Frequency",
        formula: "f = v ÷ λ",
        numbers: (n) => `${n(p.wave_speed!)} ÷ ${n(r.wavelength)}`,
        value: r.frequency,
        unit: "Hz",
      },
    ];
  },

  "physics.foundations.doppler": ({ parameters: p, result: r }) => {
    const nearer = p.direction === "towards";
    if (p.case === "light")
      return [
        {
          finds: "Wavelength received, by the IB formula",
          formula: `Δλ ÷ λ ≈ v ÷ c, so λ′ ≈ λ(1 ${nearer ? "−" : "+"} v ÷ c)`,
          numbers: (n) =>
            `${n(p.wavelength!)} × (1 ${nearer ? "−" : "+"} ${n(p.light_speed!)} ÷ 299792.458)`,
          value: r.simple_wavelength!,
          unit: "nm",
          where:
            "c is the speed of light, here in km/s like v. The rule is only for v far below c.",
        },
      ];
    if (p.case === "source")
      return [
        {
          finds: "Frequency heard",
          formula: `f′ = f × v ÷ (v ${nearer ? "−" : "+"} u_s)`,
          numbers: (n) =>
            `${n(p.frequency!)} × ${n(p.wave_speed!)} ÷ (${n(p.wave_speed!)} ${nearer ? "−" : "+"} ${n(p.speed!)})`,
          value: r.received_frequency,
          unit: "Hz",
          where: "v is the speed of the waves and u_s the speed of the source.",
        },
      ];
    return [
      {
        finds: "Frequency heard",
        formula: `f′ = f × (v ${nearer ? "+" : "−"} u_o) ÷ v`,
        numbers: (n) =>
          `${n(p.frequency!)} × (${n(p.wave_speed!)} ${nearer ? "+" : "−"} ${n(p.speed!)}) ÷ ${n(p.wave_speed!)}`,
        value: r.received_frequency,
        unit: "Hz",
        where: "v is the speed of the waves and u_o the speed of the listener.",
      },
    ];
  },

  "physics.foundations.heating": ({ parameters: p, result: r }) => {
    const supplied: Formula = {
      finds: "Energy supplied",
      formula: "Q = Pt",
      numbers: (n) => `${n(p.power!)} × ${n(p.time!)} ÷ 1000`,
      value: r.energy / 1000,
      unit: "kJ",
      where: "Dividing by 1000 turns joules into kilojoules.",
    };
    const at = r.stages.findIndex((s) => s.phase === r.phase);
    const stage = r.stages[at];
    if (!stage) return [supplied];
    const time = p.time! - stage.starts;
    if (r.phase === "melting" || r.phase === "boiling") {
      const [name, latent] =
        r.phase === "melting" ? ["melted", p.fusion_heat!] : ["boiled away", p.vaporisation_heat!];
      return [
        supplied,
        {
          finds: `Share that has ${name}`,
          formula: "Q = mL, so share = Pt ÷ (mL)",
          numbers: (n) => `${n(p.power!)} × ${n(time)} ÷ (${n(p.mass!)} × ${n(latent)}) × 100`,
          value: r.changed! * 100,
          unit: "%",
          where: `t is the time since ${r.phase} began.`,
        },
      ];
    }
    const [capacity, from] = {
      solid: [p.solid_capacity!, p.start_temperature!],
      liquid: [p.liquid_capacity!, at === 0 ? p.start_temperature! : p.melting_point!],
      gas: [p.gas_capacity!, at === 0 ? p.start_temperature! : p.boiling_point!],
    }[r.phase as "solid" | "liquid" | "gas"] as [number, number];
    return [
      supplied,
      {
        finds: "Temperature at the end",
        formula: "Q = mcΔT, so T = T₀ + Pt ÷ (mc)",
        numbers: (n) =>
          `${n(from)} + ${n(p.power!)} × ${n(time)} ÷ (${n(p.mass!)} × ${n(capacity)})`,
        value: r.temperature,
        unit: "°C",
        where: `t is the time spent as a ${r.phase}, and T₀ the temperature that stage started from.`,
      },
    ];
  },

  "physics.foundations.gas_laws": ({ parameters: p, result: { before: b, after: a, moles } }) => [
    p.keep === "temperature"
      ? {
          finds: "Pressure after",
          formula: "p₁V₁ = p₂V₂, so p₂ = p₁V₁ ÷ V₂",
          numbers: (n) => `${n(b.pressure)} × ${n(b.volume)} ÷ ${n(a.volume)}`,
          value: a.pressure,
          unit: "kPa",
        }
      : p.keep === "pressure"
        ? {
            finds: "Temperature after",
            formula: "V₁ ÷ T₁ = V₂ ÷ T₂, so T₂ = T₁V₂ ÷ V₁",
            numbers: (n) => `${n(b.temperature)} × ${n(a.volume)} ÷ ${n(b.volume)}`,
            value: a.temperature,
            unit: "K",
            where: "T must be in kelvin.",
          }
        : {
            finds: "Pressure after",
            formula: "p₁ ÷ T₁ = p₂ ÷ T₂, so p₂ = p₁T₂ ÷ T₁",
            numbers: (n) => `${n(b.pressure)} × ${n(a.temperature)} ÷ ${n(b.temperature)}`,
            value: a.pressure,
            unit: "kPa",
            where: "T must be in kelvin.",
          },
    {
      finds: "Amount of gas",
      formula: "pV = nRT, so n = pV ÷ (RT)",
      numbers: (n) => `${n(b.pressure)} × ${n(b.volume)} ÷ (8.314463 × ${n(b.temperature)})`,
      value: moles,
      unit: "mol",
      where: "Kilopascals times litres are joules, so these units need no change.",
    },
  ],

  "physics.foundations.circuits": ({ parameters: p, result: r }) => {
    const [a, b, c] = [p.resistance_1!, p.resistance_2!, p.resistance_3!];
    const total: Formula = {
      finds: "The three resistors together",
      ...{
        series: {
          formula: "R = R₁ + R₂ + R₃",
          numbers: (n: (v: number) => string) => `${n(a)} + ${n(b)} + ${n(c)}`,
        },
        parallel: {
          formula: "1 ÷ R = 1 ÷ R₁ + 1 ÷ R₂ + 1 ÷ R₃",
          numbers: (n: (v: number) => string) => `1 ÷ (1 ÷ ${n(a)} + 1 ÷ ${n(b)} + 1 ÷ ${n(c)})`,
        },
        mixed: {
          formula: "R = R₁ + R₂₃, with 1 ÷ R₂₃ = 1 ÷ R₂ + 1 ÷ R₃",
          numbers: (n: (v: number) => string) => `${n(a)} + 1 ÷ (1 ÷ ${n(b)} + 1 ÷ ${n(c)})`,
        },
      }[p.layout!],
      value: r.external_resistance,
      unit: "Ω",
    };
    return [
      total,
      {
        finds: "Current from the cell",
        formula: "ε = I(R + r), so I = ε ÷ (R + r)",
        numbers: (n) =>
          `${n(p.emf!)} ÷ (${n(r.external_resistance)} + ${n(p.internal_resistance!)})`,
        value: r.current,
        unit: "A",
        where: "ε is the emf and r the internal resistance of the cell.",
      },
      {
        finds: "Voltage across its terminals",
        formula: "V = ε − Ir",
        numbers: (n) => `${n(p.emf!)} − ${n(r.current)} × ${n(p.internal_resistance!)}`,
        value: r.terminal_voltage,
        unit: "V",
      },
    ];
  },

  "physics.foundations.waves": ({ parameters: p, result: r }) => [
    {
      finds: "Wavelength",
      formula: "v = fλ, so λ = v ÷ f",
      numbers: (n) => `${n(p.wave_speed!)} ÷ ${n(p.frequency!)}`,
      value: r.wavelength,
      unit: "m",
    },
    {
      finds: "Wavelengths between the source and your point",
      formula: "distance ÷ λ",
      numbers: (n) => `${n(p.place!)} ÷ ${n(r.wavelength)}`,
      value: r.waves_between,
      where: "Each whole wavelength is 360° of phase.",
    },
    {
      finds: "Period",
      formula: "T = 1 ÷ f",
      numbers: (n) => `1 ÷ ${n(p.frequency!)}`,
      value: r.period,
      unit: "s",
    },
  ],

  "physics.foundations.interference": ({ parameters: p, result: r }) => {
    const light = p.waves === "light";
    const spacing: Formula = {
      finds: light ? "Fringe spacing" : "Spacing of the loud places near the middle",
      formula: "s = λD ÷ d",
      numbers: (n) =>
        light
          ? `${n(p.wavelength!)} × 10⁻⁹ × ${n(p.screen!)} ÷ (${n(p.slit_gap!)} × 10⁻³)`
          : `${n(r.wavelength)} × ${n(p.line_distance!)} ÷ ${n(p.speaker_gap!)}`,
      value: r.spacing,
      unit: "m",
      where: light
        ? "D is the distance to the screen and d the distance between the slits."
        : "The formula needs D much larger than d, so here it is only a guide.",
    };
    const waves: Formula = {
      finds: "Path difference in wavelengths",
      formula: "path difference ÷ λ",
      numbers: (n) => `${n(r.path_difference)} ÷ ${n(r.wavelength)}`,
      value: r.waves_difference,
      where: "A whole number means in step. A whole number and a half means they cancel.",
    };
    if (light) return [spacing, waves];
    const [side, half, far] = [Math.abs(p.listener!), p.speaker_gap! / 2, p.line_distance!];
    return [
      {
        finds: "Path difference",
        formula: "√(D² + (y + ½d)²) − √(D² + (y − ½d)²)",
        numbers: (n) =>
          `√(${n(far)}² + (${n(side)} + ${n(half)})²) − √(${n(far)}² + (${n(side)} − ${n(half)})²)`,
        value: r.path_difference,
        unit: "m",
        where: "y is how far you stand from the middle. Each root is one speaker's path to you.",
      },
      {
        finds: "Wavelength",
        formula: "λ = v ÷ f",
        numbers: (n) => `${n(p.sound_speed!)} ÷ ${n(p.frequency!)}`,
        value: r.wavelength,
        unit: "m",
      },
      waves,
    ];
  },

  "physics.foundations.springs": ({ parameters: p, result: r }) => {
    const [k, m, x] = [p.spring_constant!, p.mass!, r.extension];
    const stored: Formula = {
      finds: "Stored energy",
      formula: "E = ½kx²",
      numbers: (n) => `0.5 × ${n(k)} × ${n(x)}²`,
      value: r.stored_energy,
      unit: "J",
      where: "x is in metres.",
    };
    if (p.situation === "hang")
      return [
        {
          finds: "Stretch",
          formula: "x = mg ÷ k",
          numbers: (n) => `${n(m)} × ${n(p.gravity!)} ÷ ${n(k)}`,
          value: x,
          unit: "m",
          where: "The spring's pull kx balances the weight mg.",
        },
        stored,
      ];
    return [
      stored,
      {
        finds: "Speed of the trolley",
        formula: "v = √(2E ÷ m)",
        numbers: (n) => `√(2 × ${n(r.stored_energy)} ÷ ${n(m)})`,
        value: r.launch_speed!,
        unit: "m/s",
        where: "All the stored energy becomes kinetic energy, ½mv².",
      },
    ];
  },

  "physics.foundations.fluid": ({ parameters: p, result: r }) => {
    const [heavy, light] =
      r.direction === "rises"
        ? [p.fluid_density!, p.ball_density!]
        : [p.ball_density!, p.fluid_density!];
    const radius = p.radius! / 1000;
    return [
      {
        finds: "Buoyancy",
        formula: "Fb = ρVg, with V = 4πr³ ÷ 3",
        numbers: (n) => `${n(p.fluid_density!)} × 4 × π × ${n(radius)}³ ÷ 3 × ${n(p.gravity!)}`,
        value: r.buoyancy,
        unit: "N",
        where: "ρ is the density of the fluid, not of the ball.",
      },
      {
        finds: "Terminal speed",
        formula: "v = 2r²gΔρ ÷ 9η",
        numbers: (n) =>
          `2 × ${n(radius)}² × ${n(p.gravity!)} × (${n(heavy)} − ${n(light)}) ÷ (9 × ${n(p.viscosity!)})`,
        value: r.terminal_speed,
        unit: "m/s",
        where:
          "It comes from setting the drag 6πηrv equal to weight minus buoyancy, or the reverse.",
      },
    ];
  },

  "physics.foundations.resistance": ({ parameters: p, result: r }) => {
    if (p.kind === "wire")
      return [
        {
          finds: "Cross-section",
          formula: "A = π(d ÷ 2)²",
          numbers: (n) => `π × (${n(p.diameter! / 1000)} ÷ 2)²`,
          value: r.area!,
          unit: "m²",
        },
        {
          finds: "Resistance",
          formula: "R = ρL ÷ A",
          numbers: (n) => `${n(p.resistivity!)} × ${n(p.length!)} ÷ ${n(r.area!)}`,
          value: r.resistance,
          unit: "Ω",
        },
      ];
    const mine = p.measure === "fixed" ? p.fixed_resistance! : r.resistance;
    return [
      {
        finds: "Reading of the voltmeter",
        formula: "V₁ = V × (R₁ ÷ (R₁ + R₂))",
        numbers: (n) =>
          `${n(p.voltage!)} × ${n(mine)} ÷ (${n(r.resistance)} + ${n(p.fixed_resistance!)})`,
        value: r.output_voltage!,
        unit: "V",
        where: "R₁ is the one with the voltmeter across it.",
      },
    ];
  },

  "physics.foundations.background": ({ parameters: p, result: { counting: c, chain: n } }) => {
    const gone = p.time! / p.half_life!;
    const halvings = Number.isInteger(gone) && gone <= 50;
    if (c)
      return [
        ...(halvings
          ? [
              {
                finds: `Counts from the source after ${gone} half-lives`,
                formula: "A = A₀ × (½)ⁿ",
                numbers: (n) => `${n(p.source_rate!)} × 0.5${raised(gone)}`,
                value: c.source,
                unit: "a minute",
              } satisfies Formula,
            ]
          : []),
        {
          finds: "Counted by the detector",
          formula: "measured = source + background",
          numbers: (n) => `${n(c.source)} + ${n(p.background_rate!)}`,
          value: c.measured,
          unit: "a minute",
          where: "In an experiment you go the other way: measure, then subtract the background.",
        },
      ];
    return [
      ...(halvings
        ? [
            {
              finds: `Parents left after ${gone} half-lives`,
              formula: "N = N₀ × (½)ⁿ",
              numbers: (print) => `${print(p.nuclei!)} × 0.5${raised(gone)}`,
              value: n!.parent,
            } satisfies Formula,
          ]
        : []),
      {
        finds: "Decays of the daughter in a minute",
        formula: "A = λN, with λ = ln 2 ÷ T½",
        numbers: (print) => `ln(2) ÷ ${print(p.daughter_half_life!)} × ${print(n!.daughter)}`,
        value: n!.daughter_activity,
      },
    ];
  },

  "physics.foundations.charges": ({ parameters: p, result: r }) => [
    {
      finds: "Force between the charges",
      formula: "F = k q₁q₂ ÷ r²",
      numbers: (n) =>
        `${n(8.9875517862e9)} × ${n(Math.abs(p.charge_1!) / 1e9)} × ${n(Math.abs(p.charge_2!) / 1e9)} ÷ ${n(p.distance! / 100)}²`,
      value: r.force,
      unit: "N",
      where: "The charges are in coulombs and r in metres. 1 nC is 10⁻⁹ C.",
    },
    {
      finds: "Field of charge 1 at P",
      formula: "E = k q ÷ r²",
      numbers: (n) =>
        `${n(8.9875517862e9)} × ${n(Math.abs(p.charge_1!) / 1e9)} ÷ ${n(Math.hypot(p.point_x!, p.point_y!) / 100)}²`,
      value: Math.hypot(...r.field_1),
      unit: "N/C",
      where: "Charge 2 adds its own field, and the two add as arrows.",
    },
  ],

  "physics.foundations.deflection": ({ parameters: p, result: r }) => {
    const parabola = p.magnetic === 0 && p.voltage !== 0;
    return [
      ...(p.voltage !== 0
        ? [
            {
              finds: "Electric field between the plates",
              formula: "E = V ÷ d",
              numbers: (n) => `${n(Math.abs(p.voltage!))} ÷ ${n(p.gap! / 100)}`,
              value: r.field,
              unit: "V/m",
            } satisfies Formula,
          ]
        : []),
      ...(p.magnetic !== 0
        ? [
            {
              finds: "Magnetic force on it",
              formula: "F = qvB",
              numbers: (n) =>
                `${n((p.particle === "alpha" ? 2 : 1) * 1.602176634e-19)} × ${n(p.speed! * 1e6)} × ${n(Math.abs(p.magnetic!) / 1000)}`,
              value: Math.abs(r.magnetic_force),
              unit: "N",
              where: "As it enters. The electric force on it is qE.",
            } satisfies Formula,
          ]
        : []),
      ...(parabola
        ? [
            {
              finds: "Time between the plates",
              formula: "t = x ÷ v",
              numbers: (n) => `${n(r.distance / 100)} ÷ ${n(p.speed! * 1e6)}`,
              value: r.time,
              unit: "s",
              where: "Nothing pushes it along the plates, so that speed stays the same.",
            } satisfies Formula,
            {
              finds: "Height it moves up",
              formula: "s = ½at², with a = F ÷ m",
              numbers: (n) => `0.5 × ${n(r.acceleration)} × ${n(r.time)}² × 100`,
              value: r.deflection,
              unit: "cm",
            } satisfies Formula,
          ]
        : []),
    ];
  },
  "physics.foundations.refraction": ({ parameters: p, result: r }) => [
    ...(r.refracted_angle === null
      ? []
      : [
          {
            finds: "Angle of refraction",
            formula: "sin θ₂ = n₁ sin θ₁ ÷ n₂",
            numbers: (n) => `sin⁻¹(${n(p.index_1!)} × sin(${n(p.angle!)}°) ÷ ${n(p.index_2!)})`,
            value: r.refracted_angle,
            unit: "°",
          } satisfies Formula,
        ]),
    ...(r.critical_angle === null
      ? []
      : [
          {
            finds: "Critical angle",
            formula: "sin θc = n₂ ÷ n₁",
            numbers: (n) => `sin⁻¹(${n(p.index_2!)} ÷ ${n(p.index_1!)})`,
            value: r.critical_angle,
            unit: "°",
          } satisfies Formula,
        ]),
    {
      finds: "Speed on the far side",
      formula: "v = c ÷ n",
      numbers: (n) => `2.998 ÷ ${n(p.index_2!)}`,
      value: r.speed_2,
      unit: "× 10⁸ m/s",
    },
    {
      finds: "Wavelength there",
      formula: "λ₂ = λ ÷ n₂",
      numbers: (n) => `${n(p.wavelength!)} ÷ ${n(p.index_2!)}`,
      value: r.wavelength_2,
      unit: "nm",
    },
  ],
  "physics.foundations.greenhouse": ({ parameters: p, result: r }) => [
    {
      finds: "Sunlight absorbed",
      formula: "I = (1 − a) × S ÷ 4",
      numbers: (n) => `(1 − ${n(p.albedo!)}) × ${n(p.solar_constant!)} ÷ 4`,
      value: r.sunlight_absorbed,
      unit: "W/m²",
    },
    {
      finds: "Infrared the ground must give off",
      formula: "I = sunlight absorbed ÷ (1 − ½e)",
      numbers: (n) => `${n(r.sunlight_absorbed)} ÷ (1 − 0.5 × ${n(p.absorbed! / 100)})`,
      value: r.ground_emits,
      unit: "W/m²",
      where: "The gases send half of what they absorb back down.",
    },
    {
      finds: "Temperature of the ground",
      formula: "I = σT⁴, so T = ⁴√(I ÷ σ)",
      numbers: (n) => `√(√(${n(r.ground_emits)} ÷ (5.67 × 10⁻⁸)))`,
      value: r.surface_temperature,
      unit: "K",
      where: "A fourth root is two square roots.",
    },
  ],
  "physics.foundations.levels": ({ parameters: p, result: r }) => {
    const [low, high] = [
      Math.min(p.start_level!, p.end_level!),
      Math.max(p.start_level!, p.end_level!),
    ];
    return [
      {
        finds: "Energy of the photon (HL)",
        formula: "E = 13.6 ÷ n₁² − 13.6 ÷ n₂², lower level first",
        numbers: () => `13.606 ÷ ${low}² − 13.606 ÷ ${high}²`,
        value: r.photon_energy,
        unit: "eV",
      },
      {
        finds: "The same in joules",
        formula: "1 eV = 1.60 × 10⁻¹⁹ J",
        numbers: (n) => `${n(r.photon_energy)} × 1.602`,
        value: r.photon_joules,
        unit: "× 10⁻¹⁹ J",
      },
      {
        finds: "Wavelength",
        formula: "λ = hc ÷ E",
        numbers: (n) => `1239.84 ÷ ${n(r.photon_energy)}`,
        value: r.wavelength,
        unit: "nm",
        where: "hc is 1239.84 eV nm, or about 1240.",
      },
    ];
  },
  "physics.foundations.gold_foil": ({ parameters: p, result: r }) => [
    {
      finds: "Closest distance if aimed at the centre (HL)",
      formula: "Eₖ = k × 2e × Ze ÷ d, so d = 2Z × ke² ÷ Eₖ",
      numbers: (n) => `2 × ${n(p.protons!)} × 1.44 ÷ ${n(p.energy!)}`,
      value: r.head_on,
      unit: "fm",
      where: "ke² is 1.44 MeV fm.",
    },
    {
      finds: "Radius of the nucleus (HL)",
      formula: "R = R₀ × ∛A",
      numbers: (n) => `1.2 × ∛(${n(p.nucleons!)})`,
      value: r.nuclear_radius,
      unit: "fm",
    },
  ],
  "physics.foundations.fission": ({ parameters: p, result: r }) => [
    {
      finds: "Neutrons that cause another fission",
      formula: "neutrons × share that stays × not in the rods × not captured",
      numbers: (n) =>
        `${n(p.released!)} × ${n(1 - p.escaped! / 100)} × ${n(1 - p.rods! / 100)} × ${n(1 - r.captured_used / 100)}`,
      value: r.multiplication,
    },
    {
      finds: "Energy of one fission",
      formula: "E = Δm × 931.5 MeV",
      numbers: (n) => `${n(r.mass_lost)} × 931.5`,
      value: r.energy,
      unit: "MeV",
    },
    {
      finds: "Fissions a second",
      formula: "power ÷ energy of one fission",
      numbers: (n) => `${n(p.power! / 1000)} ÷ ${n(r.energy_joules)} × 10`,
      value: r.fissions_per_second,
      unit: "× 10¹⁹",
      where: "The power in 10⁹ W and the energy in 10⁻¹¹ J.",
    },
  ],
  "physics.foundations.stars": ({ parameters: p, result: r }) => [
    {
      finds: "Radius, compared with the Sun’s",
      formula: "L = 4πR²σT⁴, so R ÷ R☉ = √(L ÷ L☉) × (T☉ ÷ T)²",
      numbers: (n) => `√(${n(p.luminosity!)}) × (5772 ÷ ${n(p.temperature!)})²`,
      value: r.radius,
    },
    {
      finds: "Distance",
      formula: "d = 1 ÷ p",
      numbers: (n) => `1 ÷ ${n(p.parallax!)}`,
      value: r.distance,
      unit: "pc",
    },
    {
      finds: "Mass turned into light each second",
      formula: "E = mc², so m = L ÷ c²",
      numbers: (n) => `38.28 × ${n(p.luminosity!)} ÷ 8.987552`,
      value: r.mass_lost,
      unit: "× 10⁹ kg",
      where: "The Sun gives 3.828 × 10²⁶ W, and c² is 8.987552 × 10¹⁶ m²/s².",
    },
  ],
  "physics.foundations.rotation": ({ parameters: p, result: { slope: s, axle: a, ...r } }) => {
    if (s) {
      const [sin, grip] = [`sin(${p.angle!}°)`, `cos(${p.angle!}°)`];
      return [
        s.rolls
          ? {
              finds: "Acceleration",
              formula: "a = g sin θ ÷ (1 + I ÷ mr²)",
              numbers: (n) => `9.81 × ${sin} ÷ (1 + ${n(r.inertia_factor)})`,
              value: s.acceleration,
              unit: "m/s²",
              where: "I ÷ mr² depends only on the shape.",
            }
          : {
              finds: "Acceleration",
              formula: "a = g sin θ − μg cos θ",
              numbers: (n) => `9.81 × ${sin} − ${n(p.friction!)} × 9.81 × ${grip}`,
              value: s.acceleration,
              unit: "m/s²",
              where: "It slips, so friction is as strong as it can be.",
            },
        {
          finds: "Speed at the bottom",
          formula: "v² = 2as",
          numbers: (n) => `√(2 × ${n(s.acceleration)} × ${n(p.length!)})`,
          value: s.speed,
          unit: "m/s",
        },
      ];
    }
    return [
      {
        finds: "Torque",
        formula: "τ = Fr sin θ",
        numbers: (n) => `${n(p.force!)} × ${n(p.radius!)} × sin(${p.force_angle!}°)`,
        value: a!.torque,
        unit: "N m",
      },
      {
        finds: "Angular momentum",
        formula: "L = τΔt",
        numbers: (n) => `${n(a!.torque)} × ${n(p.push_time!)}`,
        value: a!.angular_momentum,
        unit: "kg m²/s",
      },
      {
        finds: "Angular speed at the end",
        formula: "L = Iω, so ω = L ÷ I",
        numbers: (n) => `${n(a!.angular_momentum)} ÷ ${n(a!.inertia_after)}`,
        value: a!.angular_speed_after,
        unit: "rad/s",
        where: "With I of the body and the clay together.",
      },
    ];
  },
  "physics.foundations.relativity": ({ parameters: p, result: r }) => {
    const ship = p.journey === "ship";
    const [way, time] = ship ? ["ly", "years"] : ["km", "µs"];
    return [
      {
        finds: "Lorentz factor",
        formula: "γ = 1 ÷ √(1 − v² ÷ c²)",
        numbers: (n) => `1 ÷ √(1 − ${n(p.speed!)}²)`,
        value: r.gamma,
      },
      {
        finds: "Time for the traveller",
        formula: "Δt₀ = Δt ÷ γ",
        numbers: (n) => `${n(r.time_outside)} ÷ ${n(r.gamma)}`,
        value: r.time_inside,
        unit: time,
        where: "Proper time: on the one clock that is at the start and at the end.",
      },
      {
        finds: "Way for the traveller",
        formula: "L = L₀ ÷ γ",
        numbers: (n) => `${n(r.distance_outside)} ÷ ${n(r.gamma)}`,
        value: r.distance_inside,
        unit: way,
      },
    ];
  },
  "physics.foundations.thermodynamics": ({ parameters: p, result: r }) => {
    if (p.process === "free")
      return [
        {
          finds: "Change of entropy",
          formula: "ΔS = nR × ln(V₂ ÷ V₁)",
          numbers: (n) => `${n(r.moles)} × 8.314463 × ln(${n(p.expansion!)})`,
          value: r.entropy,
          unit: "J/K",
          where: "As if it had expanded slowly: entropy depends only on start and end.",
        },
      ];
    if (p.process === "carnot")
      return [
        {
          finds: "Efficiency",
          formula: "η = 1 − T_cold ÷ T_hot",
          numbers: (n) => `1 − ${n(p.cold!)} ÷ ${n(p.temperature!)}`,
          value: r.efficiency!,
        },
        {
          finds: "Work of one cycle",
          formula: "W = Q in − Q out",
          numbers: (n) => `${n(r.heat_in)} − ${n(r.heat_out)}`,
          value: r.work,
          unit: "J",
        },
      ];
    const warms = {
      finds: "Change of internal energy",
      formula: "ΔU = 3/2 nRΔT",
      numbers: (n: (v: number) => string) =>
        `1.5 × ${n(r.moles)} × 8.314463 × (${n(r.states.at(-1)!.temperature)} − ${n(p.temperature!)})`,
      value: r.energy,
      unit: "J",
    };
    const sum = {
      finds: "Heat",
      formula: "Q = ΔU + W",
      numbers: (n: (v: number) => string) => `${n(r.energy)} + ${n(r.work)}`,
      value: r.heat,
      unit: "J",
    };
    if (p.process === "isobaric")
      return [
        {
          finds: "Work",
          formula: "W = PΔV",
          numbers: (n) => `${n(p.pressure!)} × (${n(r.states[1]!.volume)} − ${n(p.volume!)})`,
          value: r.work,
          unit: "J",
          where: "1 kPa × 1 litre is 1 J.",
        },
        warms,
        sum,
      ];
    if (p.process === "isothermal")
      return [
        {
          finds: "Work, and also the heat",
          formula: "W = nRT × ln(V₂ ÷ V₁)",
          numbers: (n) =>
            `${n(r.moles)} × 8.314463 × ${n(p.temperature!)} × ln(${n(p.expansion!)})`,
          value: r.work,
          unit: "J",
          where: "The area under the curve; the syllabus doesn’t ask for this formula.",
        },
      ];
    return [warms];
  },
  "physics.foundations.induction": ({ parameters: p, result: r }) => {
    const current = {
      finds: p.setup === "coil" ? "Largest current" : "Current",
      formula: "I = ε ÷ R",
      numbers: (n: (v: number) => string) => `${n(Math.abs(r.emf))} ÷ ${n(p.resistance!)}`,
      value: Math.abs(r.current),
      unit: "A",
    };
    if (p.setup === "rod")
      return [
        {
          finds: "Voltage",
          formula: "ε = BvL",
          numbers: (n) => `${n(p.field!)} × ${n(Math.abs(p.speed!))} × ${n(p.length!)}`,
          value: Math.abs(r.emf),
          unit: "V",
        },
        current,
        {
          finds: "Force on the rod",
          formula: "F = BIL",
          numbers: (n) => `${n(p.field!)} × ${n(Math.abs(r.current))} × ${n(p.length!)}`,
          value: Math.abs(r.force!),
          unit: "N",
        },
      ];
    if (p.setup === "coil")
      return [
        {
          finds: "Largest voltage",
          formula: "ε = NBAω, with ω = 2πf",
          numbers: (n) =>
            `${n(p.turns!)} × ${n(p.field!)} × ${n(p.area! / 1e4)} × 2 × π × ${n(p.frequency!)}`,
          value: r.emf,
          unit: "V",
          where: "The area in m².",
        },
        current,
      ];
    return [
      {
        finds: "Voltage",
        formula: "ε = −N × (ΔΦ ÷ Δt), with ΔΦ = AΔB",
        numbers: (n) =>
          `−${n(p.turns!)} × ${n(p.area! / 1e4)} × (${n(p.end_field!)} − ${n(p.field!)}) ÷ ${n(p.change_time!)}`,
        value: r.emf,
        unit: "V",
        where: "The area in m².",
      },
      current,
    ];
  },
  "physics.foundations.quantum": ({ parameters: p, result: r }) => {
    const { photoelectric: e, compton: c, electrons: w } = r;
    if (e)
      return [
        {
          finds: "Energy of a photon",
          formula: "E = hc ÷ λ",
          numbers: (n) => `1239.84 ÷ ${n(p.wavelength!)}`,
          value: e.photon_energy,
          unit: "eV",
          where: "hc is 1239.84 eV nm, or about 1240.",
        },
        ...(e.emitted
          ? [
              {
                finds: "Energy of the fastest electrons",
                formula: "E = hf − Φ",
                numbers: (n: (v: number) => string) =>
                  `${n(e.photon_energy)} − ${n(p.work_function!)}`,
                value: e.max_energy!,
                unit: "eV",
              },
            ]
          : []),
      ];
    if (c)
      return [
        {
          finds: "The wavelength grows by",
          formula: "Δλ = h ÷ (mc) × (1 − cos θ)",
          numbers: () => `2.42631 × (1 − cos(${p.scattering!}°))`,
          value: c.shift,
          unit: "pm",
          where: "h ÷ (mc) is 2.42631 pm.",
        },
        {
          finds: "Energy the electron gets",
          formula: "E = hc ÷ λ − hc ÷ λ′",
          numbers: (n) => `1239.84 ÷ ${n(p.xray!)} − 1239.84 ÷ ${n(c.new_wavelength)}`,
          value: c.electron_energy,
          unit: "keV",
          where: "hc is 1239.84 keV pm.",
        },
      ];
    return [
      {
        finds: "Momentum",
        formula: "qV = p² ÷ 2m, so p = √(2mqV)",
        numbers: (n) => `√(2 × 0.910938 × 1.602177 × ${n(p.voltage!)} ÷ 10)`,
        value: w!.momentum,
        unit: "× 10⁻²⁴ kg m/s",
        where: "m is 9.10938 × 10⁻³¹ kg and q is 1.602177 × 10⁻¹⁹ C.",
      },
      {
        finds: "Wavelength",
        formula: "λ = h ÷ p",
        numbers: (n) => `0.662607 ÷ ${n(w!.momentum)}`,
        value: w!.wavelength,
        unit: "nm",
        where: "h is 6.62607 × 10⁻³⁴ J s.",
      },
      ...(w!.angle === null
        ? []
        : [
            {
              finds: "Angle of the maximum",
              formula: "d sin θ = λ",
              numbers: (n: (v: number) => string) =>
                `sin⁻¹(${n(w!.wavelength)} ÷ ${n(p.spacing!)})`,
              value: w!.angle!,
              unit: "°",
            },
          ]),
    ];
  },
};
