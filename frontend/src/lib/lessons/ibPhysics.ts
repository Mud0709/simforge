/** Lessons of the IB physics pages built from the kit. */
import type { KitResponses } from "@/lib/foundations/kit/types";
import { say } from "./say";
import type { LessonPlan } from "./types";

type Plan<K extends keyof KitResponses> = LessonPlan<KitResponses[K]>;

export const slope: Plan<"physics.foundations.slope"> = {
  offer: "See why a block stays on a slope or slides down it, in 4 short steps.",
  steps: [
    {
      title: "Three forces",
      settings: { slope_angle: "10" },
      say:
        "Gravity pulls the block straight down. The slope pushes back at a right angle to its " +
        "surface: the normal force. Friction acts along the slope and stops the block sliding.",
      ask: "Make the slope steeper. Raise {θ} until the block slides.",
      change: "slope_angle",
      to: "25",
      meets: (_, r) => r.result.state === "slides_down",
      reply: (r) =>
        "A steeper slope turns more of the weight along it. This block slips at anything steeper " +
        `than ${say(r.result.slipping_angle, "°")}, because friction can’t get any bigger.`,
    },
    {
      title: "How strong friction is",
      settings: { slope_angle: "30" },
      say:
        "{μs} and {μd} say how rough the surfaces are. {μs} sets the most friction can be before " +
        "the block moves. {μd} sets the friction once it slides: {μd} times the normal force.",
      ask: "Set {μd} to 0, as if it slid on ice. What happens to the acceleration?",
      change: "dynamic_friction",
      to: "0",
      reply: (r) =>
        `It goes up from 2.36 to ${say(Math.abs(r.result.acceleration), "m/s²")}. With no friction ` +
        "it is {g} × sin {θ}.",
    },
    {
      title: "A heavier block",
      settings: { slope_angle: "30" },
      say: "This 5 kg block slides down with an acceleration of 2.36 m/s².",
      ask: "Guess what a block twice as heavy does. Then set {m} to 10 kg.",
      change: "mass",
      to: "10",
      reply: (r) =>
        `Still ${say(Math.abs(r.result.acceleration), "m/s²")}. Every force doubles, but so does ` +
        "the mass they have to move.",
    },
    {
      title: "Balanced forces",
      settings: { slope_angle: "30" },
      say:
        "The forces along the slope don’t cancel, so the block speeds up: Newton’s second law. If " +
        "they cancel, a block at rest stays at rest: Newton’s first law.",
      ask: "Push it up the slope just enough to hold it still: change {F}.",
      change: "push",
      to: "10",
      meets: (_, r) => r.result.state === "rests",
      reply: (r) =>
        `Now they cancel. Any push from ${say(r.result.push_to_hold ?? 0, "N")} to ` +
        `${say(r.result.push_to_move_up ?? 0, "N")} holds it, because friction takes up the rest.`,
    },
  ],
};

export const energy: Plan<"physics.foundations.energy"> = {
  offer: "Follow the energy from the top of a slope to the bottom, in 4 short steps.",
  steps: [
    {
      title: "Height becomes speed",
      settings: { shape: "straight", resistance: "0" },
      say:
        "At the top the ball has 98.1 J of potential energy, {m}{g}{h}. On the way down it turns " +
        "into kinetic energy, ½{m}{v}². The total stays the same.",
      ask: "Will a heavier ball be faster at the bottom? Set {m} to 4 kg.",
      change: "mass",
      to: "4",
      reply: (r) =>
        `No, still ${say(r.result.track!.end_speed!, "m/s")}. It has twice the energy, but also ` +
        "twice the mass to move.",
    },
    {
      title: "A higher start",
      settings: { shape: "straight", resistance: "0" },
      say: "From 5 m high, the ball reaches the bottom at 9.9 m/s.",
      ask: "Start 4 times as high: set {h} to 20 m. Is it 4 times as fast?",
      change: "height",
      to: "20",
      reply: (r) =>
        `Only twice: ${say(r.result.track!.end_speed!, "m/s")}. The energy is 4 times as big, but ` +
        "kinetic energy grows with {v}², and 2² = 4.",
    },
    {
      title: "Where friction takes it",
      settings: { shape: "straight", resistance: "0" },
      say:
        "Nothing holds the ball back yet. A resistive force {F} takes energy out of the motion and " +
        "turns it into heat: the force times the distance.",
      ask: "Set {F} to 3 N. The track is 13 m long, so how much becomes heat?",
      change: "resistance",
      to: "3",
      reply: (r) =>
        `3 N × 13 m = ${say(r.result.track!.thermal, "J")}. No energy is lost, but less is left as ` +
        `motion, so it ends at ${say(r.result.track!.end_speed!, "m/s")}.`,
    },
    {
      title: "Power and efficiency",
      settings: { situation: "motor" },
      say:
        "This motor takes in 50 J every second: a power of 50 W. In 4 s that is 200 J, but lifting " +
        "2 kg by 5 m only needs 98.1 J. Its efficiency is 98.1 ÷ 200 = 49%.",
      ask: "Lift it faster with the same power: set {t} to 2.5 s.",
      change: "time",
      to: "2.5",
      reply: (r) =>
        `It takes in only ${say(r.result.motor!.input_energy, "J")} for the same lift, so its ` +
        `efficiency rises to ${say(100 * r.result.motor!.efficiency, "%")}.`,
    },
  ],
};

export const standingWaves: Plan<"physics.foundations.standing_waves"> = {
  offer: "Find out what a string or a pipe does when it plays a note, in 4 short steps.",
  steps: [
    {
      title: "A wave that stays in place",
      settings: { harmonic: "1" },
      say:
        "Waves run along the string and bounce back from its ends. Together they make a standing " +
        "wave. A point that never moves is a node. The point that swings most is an antinode.",
      ask: "This is harmonic 1, with one loop. Set {n} to 3 and count the nodes.",
      change: "harmonic",
      to: "3",
      reply: (r) =>
        `Three loops and ${r.result.nodes.length} nodes, counting both ends. The note is 3 times ` +
        `as high: ${say(r.result.frequency, "Hz")} instead of 220 Hz.`,
    },
    {
      title: "Length and wavelength",
      settings: { harmonic: "1" },
      say:
        "One loop is half a wavelength, so the wavelength {λ} is twice {L}: 1.3 m. The frequency is " +
        "{f} = {v} ÷ {λ} = 286 ÷ 1.3 = 220 Hz.",
      ask: "Press the string in the middle, as on a guitar: set {L} to 0.325 m.",
      change: "length",
      to: "0.325",
      reply: (r) =>
        `Half the length makes twice the frequency, ${say(r.result.frequency, "Hz")}. In music that ` +
        "is one octave higher.",
    },
    {
      title: "Tightening the string",
      settings: { harmonic: "1" },
      say: "Waves travel faster along a tighter string. The wavelength stays 1.3 m.",
      ask: "Double {v} to 572 m/s. What happens to the note?",
      change: "wave_speed",
      to: "572",
      reply: (r) =>
        `The frequency doubles to ${say(r.result.frequency, "Hz")}. This is how a guitar is tuned.`,
    },
    {
      title: "Air in a pipe",
      settings: { medium: "open_pipe", harmonic: "1", length: "0.5", wave_speed: "340" },
      say:
        "In a pipe the air itself vibrates. It moves most at an open end, so both ends are " +
        "antinodes here. The note is 340 Hz.",
      ask: "Close one end: change what vibrates.",
      change: "medium",
      to: "closed_pipe",
      reply: (r) =>
        "Air can’t move at the closed end, so that is a node. Only a quarter of a wavelength fits " +
        `now, and the note drops to half: ${say(r.result.frequency, "Hz")}.`,
    },
  ],
};

export const doppler: Plan<"physics.foundations.doppler"> = {
  offer: "Hear why a siren drops as it drives past, in 4 short steps.",
  steps: [
    {
      title: "A source that moves",
      settings: { speed: "0" },
      say:
        "The source sends 500 waves a second: a frequency {f} of 500 Hz. It stands still, so you " +
        "receive 500 a second too.",
      ask: "Let the source come closer: set {u} to 100 m/s.",
      change: "speed",
      to: "100",
      reply: (r) =>
        "It chases its own waves, so they bunch up in front. More reach you each second: " +
        `${say(r.result.received_frequency, "Hz")}, a higher note.`,
    },
    {
      title: "Moving away",
      settings: { speed: "30" },
      say: "An ambulance comes closer at 30 m/s. You hear 548 Hz instead of 500 Hz.",
      ask: "Now it has passed you. Change the direction to further away.",
      change: "direction",
      to: "away",
      reply: (r) =>
        `The waves behind it are stretched, so you hear ${say(r.result.received_frequency, "Hz")}. ` +
        "That drop as it passes is the Doppler effect.",
    },
    {
      title: "Moving yourself",
      settings: { speed: "100" },
      say: "The source comes closer at 100 m/s and you hear 708 Hz.",
      ask: "Let the listener move at that speed instead. Do you hear the same note?",
      change: "case",
      to: "observer",
      reply: (r) =>
        `No, ${say(r.result.received_frequency, "Hz")}. A source that stands still doesn’t squeeze ` +
        "its waves. You only run into them more often.",
    },
    {
      title: "Light from a galaxy",
      settings: { case: "light" },
      say:
        "Light does it too. This galaxy comes closer at 3000 km/s, so the wavelength {λ} we receive " +
        "is shorter than the 656 nm it sent. That is a blueshift.",
      ask: "Send the galaxy further away.",
      change: "direction",
      to: "away",
      reply: (r) =>
        `Now it is longer, ${say(r.result.received_wavelength, "nm")}: a redshift. Almost every ` +
        "distant galaxy shows one, which is how we know the universe expands.",
    },
  ],
};

export const heating: Plan<"physics.foundations.heating"> = {
  offer: "Turn ice into boiling water and see why the graph has flat parts, in 4 short steps.",
  steps: [
    {
      title: "Warming the ice",
      settings: { time: "10" },
      say:
        "The heater gives 1000 J every second. The ice starts at −20 °C and warms up. How fast " +
        "depends on its mass and on its specific heat capacity: {Q} = {m}{c}Δ{T}.",
      ask: "Heat it for longer: raise {t} until the ice is melting.",
      change: "time",
      to: "100",
      meets: (_, r) => r.result.phase === "melting",
      reply:
        "The heater is still on, but the temperature stays at 0 °C. The energy now goes into " +
        "breaking up the solid, not into warming it.",
    },
    {
      title: "Latent heat",
      settings: { time: "100" },
      say:
        "Melting 1 kg of ice takes 334,000 J. That is its latent heat {L}. For 0.5 kg, {Q} = " +
        "{m}{L} = 167,000 J.",
      ask: "At 1000 J a second, how long does melting take? Raise {t} until it is all water.",
      change: "time",
      to: "200",
      meets: (_, r) => r.result.phase === "liquid",
      reply:
        "Melting takes 167 s. It starts at 21 s and ends at 188 s. After that the water starts to " +
        "warm up.",
    },
    {
      title: "Reading the graph",
      settings: { time: "600" },
      say:
        "The graph is flat twice: at 0 °C the ice melts, at 100 °C the water boils. In between it " +
        "climbs.",
      ask: "Double {P} to 2000 W. Which parts of the graph change?",
      change: "power",
      to: "2000",
      reply:
        "Everything takes half as long, so the slopes are steeper and the flat parts shorter. The " +
        "flat parts stay at 0 °C and 100 °C.",
      show: "graphs",
    },
    {
      title: "More to heat",
      settings: { time: "600" },
      say: "After 600 s, this half kilogram is boiling at 100 °C.",
      ask: "Set {m} to 1 kg. How far does the same heater get in the same time?",
      change: "mass",
      to: "1",
      reply: (r) =>
        `Only to ${say(r.result.temperature, "°C")}. Twice the mass needs twice the energy at every ` +
        "stage.",
    },
  ],
};

export const gasLaws: Plan<"physics.foundations.gas_laws"> = {
  offer: "Squeeze and heat a gas to see what its particles do, in 4 short steps.",
  steps: [
    {
      title: "What pressure is",
      settings: { new_volume: "2" },
      say:
        "A gas is particles flying around. Each time they hit a wall they push on it, and all those " +
        "hits together are the pressure {p}. This gas has 2 litres and is at 100 kPa.",
      ask: "Squeeze it into half the space: set {V₂} to 1 litre.",
      change: "new_volume",
      to: "1",
      reply: (r) =>
        "With half the space they hit the walls twice as often, so the pressure doubles to " +
        `${say(r.result.after.pressure, "kPa")}.`,
    },
    {
      title: "Boyle’s law",
      settings: {},
      say:
        "At a constant temperature, {p} × {V} stays the same: 100 × 2 = 200 before, and 200 × 1 = " +
        "200 after.",
      ask: "Work out the pressure at 0.5 litres. Then set {V₂} to check it.",
      change: "new_volume",
      to: "0.5",
      reply: (r) =>
        `200 ÷ 0.5 = ${say(r.result.after.pressure, "kPa")}. You just used Boyle’s law.`,
    },
    {
      title: "Heating a sealed box",
      settings: { keep: "volume", new_temperature: "300" },
      say:
        "Temperature tells you how fast the particles move on average. Gas laws need it in kelvin, " +
        "which starts at absolute zero, −273 °C. 300 K is a warm day.",
      ask: "The box can’t grow. Double the temperature: set {T₂} to 600 K.",
      change: "new_temperature",
      to: "600",
      reply: (r) =>
        "Faster particles hit harder and more often. The pressure doubles to " +
        `${say(r.result.after.pressure, "kPa")}.`,
    },
    {
      title: "Room to grow",
      settings: { keep: "pressure", new_volume: "2" },
      say:
        "Now the gas can push its lid up, so the pressure stays the same. To take up more space at " +
        "the same pressure, it has to be hotter.",
      ask: "Let it grow to twice the size: set {V₂} to 4 litres.",
      change: "new_volume",
      to: "4",
      reply: (r) =>
        `It has to reach ${say(r.result.after.temperature, "K")}, twice 300 K. All three rules are ` +
        "one equation: {p}{V} = {n}{R}{T}.",
    },
  ],
};

const THREE = {
  layout: "series",
  resistance_1: "2",
  resistance_2: "4",
  resistance_3: "6",
  internal_resistance: "0",
};

export const circuits: Plan<"physics.foundations.circuits"> = {
  offer: "Learn what voltage, current and resistance do in a circuit, in 4 short steps.",
  steps: [
    {
      title: "Voltage, current, resistance",
      settings: THREE,
      say:
        "The cell pushes charge around: its push is a voltage of 12 V. The flow is the current, in " +
        "amperes. Resistors hold it back: 2 + 4 + 6 = 12 Ω. So the current is 12 V ÷ 12 Ω = 1 A.",
      ask: "Double the push: set {ε} to 24 V.",
      change: "emf",
      to: "24",
      reply: (r) =>
        `The current doubles to ${say(r.result.current, "A")}. That is Ohm’s law: current = voltage ` +
        "÷ resistance.",
    },
    {
      title: "In series",
      settings: THREE,
      say:
        "In series there is one path, so the same 1 A goes through all three. They share the 12 V: " +
        "the 2 Ω gets 2 V, the 4 Ω gets 4 V and the 6 Ω gets 6 V.",
      ask: "Set {R₃} to 18 Ω. What happens to the current everywhere?",
      change: "resistance_3",
      to: "18",
      reply: (r) =>
        `It halves to ${say(r.result.current, "A")}, also in the two you didn’t touch. {R₃} now ` +
        `takes ${say(r.result.resistors[2]!.voltage, "V")} of the 12 V.`,
    },
    {
      title: "In parallel",
      settings: THREE,
      say: "One path, 12 Ω in total, 1 A from the cell.",
      ask: "Give each resistor its own path: change the connection to all in parallel.",
      change: "layout",
      to: "parallel",
      reply: (r) =>
        "Now each one gets the full 12 V, and their currents add up to " +
        `${say(r.result.current, "A")}. More paths make it easier for charge to flow.`,
    },
    {
      title: "A real cell",
      settings: { internal_resistance: "0" },
      say:
        "A real cell has some resistance {r} inside it, so part of its push is used up before the " +
        "charge gets out. Here {r} is 0, and the circuit gets all 12 V.",
      ask: "Set {r} to 1 Ω. How much voltage is left for the circuit?",
      change: "internal_resistance",
      to: "1",
      reply: (r) =>
        `${say(r.result.terminal_voltage, "V")}. The other ${say(r.result.lost_voltage, "V")} is ` +
        "used up inside the cell, which is why a cell gets warm.",
    },
  ],
};
