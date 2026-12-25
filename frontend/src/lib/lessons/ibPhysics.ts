/** Lessons of the IB physics pages built from the kit. */
import type { KitResponses } from "@/lib/foundations/kit/types";
import { num } from "@/lib/workspace/answers/words";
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

export const waves: Plan<"physics.foundations.waves"> = {
  offer: "See what a wave carries and what it leaves behind, in 4 short steps.",
  steps: [
    {
      title: "Only the pattern travels",
      settings: {},
      say:
        "Watch the orange point. It only swings up and down on the spot, while the pattern moves " +
        "past it. A wave carries energy, not matter. This one is transverse: it swings across.",
      ask: "Change the type to longitudinal. Which way does the point swing now?",
      change: "kind",
      to: "longitudinal",
      reply:
        "Along the wave. The slices bunch up and spread out, and that pattern travels. Sound in " +
        "air is a wave like this.",
    },
    {
      title: "How long is one wave?",
      settings: {},
      say:
        "The source makes 2 waves a second ({f}), and in that second they travel 1 m ({v}). Two " +
        "waves fit in 1 m, so each is 0.5 m long. That is the wavelength: {λ} = {v} ÷ {f}.",
      ask: "Set {f} to 4 Hz. How long is each wave now?",
      change: "frequency",
      to: "4",
      reply: (r) =>
        `${say(r.result.wavelength, "m")}. Four waves have to fit in the same 1 m, so each is half ` +
        "as long.",
    },
    {
      title: "A bigger wave",
      settings: {},
      say: "The amplitude {A} is how far a point swings from the middle. Here it is 5 cm.",
      ask: "Does a bigger wave arrive sooner? Set {A} to 10 cm.",
      change: "amplitude",
      to: "10",
      reply: (r) =>
        `No. It still takes ${say(r.result.delay, "s")} to reach the orange point. Each point ` +
        `swings further and faster, up to ${say(r.result.top_speed, "m/s")}, but the pattern ` +
        "travels at the same {v}.",
    },
    {
      title: "In step, or opposite",
      settings: {},
      say:
        "The orange point is 0.75 m from the source: 1½ wavelengths. So it goes up when the source " +
        "goes down. Its phase difference is 180°.",
      ask: "Move the point to where it swings exactly in step with the source: change {x}.",
      change: "place",
      to: "0.5",
      meets: (x, r) => x > 0 && r.result.phase_difference < 0.5,
      reply: (r) =>
        `${say(r.parameters.place!, "m")} is a whole number of wavelengths, so the phase ` +
        "difference is 0°. Points a whole wavelength apart always move together.",
    },
  ],
};

export const interference: Plan<"physics.foundations.interference"> = {
  offer: "See how two lights can make darkness, in 4 short steps.",
  steps: [
    {
      title: "Bright in the middle",
      settings: { screen_place: "0" },
      say:
        "Light from two slits meets on a screen. In the middle both paths are the same length, so " +
        "the waves arrive in step and add up: it is bright.",
      ask: "Move {x} away from the middle until you find a dark place.",
      change: "screen_place",
      to: "2.5",
      meets: (_, r) => r.result.meeting === "opposite",
      reply: (r) =>
        `One path is now ${num(r.result.waves_difference, 2)} wavelengths longer. At a half, and ` +
        "at 1½ or 2½, a top of one wave meets a bottom of the other, and they cancel.",
    },
    {
      title: "Which colour spreads more?",
      settings: {},
      say:
        "The bright lines are called fringes. In this red light the first one is 5.06 mm from the " +
        "middle, and the others follow at the same distance.",
      ask: "Change the light to blue: set {λ} to 450 nm.",
      change: "wavelength",
      to: "450",
      reply: (r) =>
        `Now they are ${say(1e3 * r.result.spacing, "mm")} apart. Blue waves are shorter, so you ` +
        "don’t have to go as far out for one path to be a whole wave longer.",
    },
    {
      title: "Slits closer together",
      settings: {},
      say:
        "The distance between fringes is {λ}{D} ÷ {d}: the wavelength times the distance to the " +
        "screen, divided by the gap between the slits.",
      ask: "Halve the gap: set {d} to 0.125 mm. Do the fringes move closer too?",
      change: "slit_gap",
      to: "0.125",
      reply: (r) =>
        `No, further apart: ${say(1e3 * r.result.spacing, "mm")}. {d} is under the line of the ` +
        "fraction, so half the gap gives twice the spacing.",
    },
    {
      title: "Sound does it too",
      settings: { waves: "sound" },
      say:
        "Two speakers play the same note, and its waves are 0.4 m long. Where you stand, one path " +
        "is half a wave longer, so it is quiet between two loud speakers.",
      ask: "Put the speakers almost together: set {d} to 0.1 m. Is there still a quiet place?",
      change: "speaker_gap",
      to: "0.1",
      reply:
        "No. The paths can never differ by more than the 0.1 m between the speakers, and it takes " +
        "0.2 m, half a wave, to cancel.",
    },
  ],
};

export const springs: Plan<"physics.foundations.springs"> = {
  offer: "See how a spring pulls back and stores energy, in 4 short steps.",
  steps: [
    {
      title: "Twice the load",
      settings: {},
      say:
        "This load stretches the spring until its pull is as big as the weight, 4.91 N. That takes " +
        "9.81 cm.",
      ask: "Hang up twice as much: set {m} to 1 kg. How far does it stretch?",
      change: "mass",
      to: "1",
      reply: (r) =>
        `${say(100 * r.result.extension, "cm")}, twice as far. The force grows in step with the ` +
        "stretch. That is Hooke’s law: {F} = {k}{x}.",
    },
    {
      title: "A stiffer spring",
      settings: {},
      say:
        "Stretching a spring stores energy in it, ½{k}{x}². Here that is 0.241 J: the shaded " +
        "triangle under the force graph.",
      ask: "Take a spring twice as stiff: set {k} to 100 N/m. Does it store more?",
      change: "spring_constant",
      to: "100",
      reply: (r) =>
        `No, half as much: ${say(r.result.stored_energy, "J")}. The same load stretches it only ` +
        "half as far, and the stretch counts squared.",
    },
    {
      title: "Let it go",
      settings: { situation: "launch" },
      say:
        "Squeeze the spring by 10 cm and let go. It gives all of its 0.25 J to the trolley, which " +
        "leaves at 1 m/s.",
      ask: "Squeeze it twice as far: set {x} to 20 cm. How fast does the trolley leave?",
      change: "squeeze",
      to: "20",
      reply: (r) =>
        `At ${say(r.result.launch_speed!, "m/s")}, twice as fast. The spring stored ` +
        `${say(r.result.stored_energy, "J")}, 4 times as much, and kinetic energy grows with {v}².`,
    },
    {
      title: "A heavier trolley",
      settings: { situation: "launch" },
      say: "The energy depends on the spring and the squeeze. The mass isn’t in ½{k}{x}².",
      ask: "Make the trolley 4 times as heavy: set {m} to 2 kg.",
      change: "mass",
      to: "2",
      reply: (r) =>
        `It gets the same ${say(r.result.stored_energy, "J")} but leaves at only ` +
        `${say(r.result.launch_speed!, "m/s")}. With 4 times the mass, half the speed holds the ` +
        "same energy.",
    },
  ],
};

export const fluid: Plan<"physics.foundations.fluid"> = {
  offer: "See why things sink, rise or stay put in a fluid, in 4 short steps.",
  steps: [
    {
      title: "Three forces",
      settings: {},
      say:
        "A steel ball sinks in glycerol. Its weight pulls down. Buoyancy pushes up. Drag holds it " +
        "back more the faster it goes, until the three balance and its speed stops changing.",
      ask: "That final speed is 1.02 cm/s here. Try a ball twice as wide: set {r} to 2 mm.",
      change: "radius",
      to: "2",
      reply: (r) =>
        `${say(100 * r.result.terminal_speed, "cm/s")}, 4 times as fast. The bigger ball has 8 ` +
        "times the weight, but at the same speed only twice the drag.",
    },
    {
      title: "Thicker fluid",
      settings: {},
      say: "Viscosity {η} says how thick a fluid is. Stokes’ law gives the drag: 6π{η}{r}{v}.",
      ask: "Make the fluid twice as thick: set {η} to 2.8 Pa s.",
      change: "viscosity",
      to: "2.8",
      reply: (r) =>
        `The ball ends up half as fast, at ${say(100 * r.result.terminal_speed, "cm/s")}. In a ` +
        "fluid twice as thick, half the speed gives the same drag.",
    },
    {
      title: "Lighter than the fluid",
      settings: {},
      say:
        "Buoyancy is the weight of the fluid the ball pushes aside. This fluid has a density " +
        "{ρf} of 1260 kg/m³. Steel has 7800, so its weight wins and it sinks.",
      ask: "Use a wooden ball: set {ρb} to 700 kg/m³.",
      change: "ball_density",
      to: "700",
      reply:
        "It rises. The fluid it pushes aside weighs more than the ball does, so buoyancy wins. " +
        "Drag now points down, because it always acts against the motion.",
    },
    {
      title: "Neither up nor down",
      settings: { ball_density: "700" },
      say: "So a dense ball sinks and a light one rises. Somewhere in between it does neither.",
      ask: "Find the density {ρb} at which the ball stays where you put it.",
      change: "ball_density",
      to: "1260",
      meets: (_, r) => r.result.direction === "floats",
      reply:
        "Exactly as dense as the fluid. Its weight and the buoyancy cancel, and with no motion " +
        "there is no drag. A submarine stays at one depth this way.",
    },
  ],
};

export const resistance: Plan<"physics.foundations.resistance"> = {
  offer: "See what makes a wire resist, and how a sensor works, in 5 short steps.",
  steps: [
    {
      title: "A longer wire",
      settings: {},
      say:
        "This nichrome wire is 1 m long. Its resistance is 8.75 Ω, so 6 V drives 0.685 A " +
        "through it.",
      ask: "Make it twice as long: set {L} to 2 m.",
      change: "length",
      to: "2",
      reply: (r) =>
        `Twice the resistance, ${say(r.result.resistance, "Ω")}, and half the current. The current ` +
        "has twice as much metal to get through.",
    },
    {
      title: "A thicker wire",
      settings: {},
      say: "A thicker wire gives the current more room, like a wider pipe.",
      ask: "Make it twice as thick: set {d} to 0.8 mm. Is the resistance half of 8.75 Ω?",
      change: "diameter",
      to: "0.8",
      reply: (r) =>
        `Less: a quarter, ${say(r.result.resistance, "Ω")}. What counts is the area of the cut end, ` +
        "and twice the diameter gives 4 times the area.",
    },
    {
      title: "Another metal",
      settings: {},
      say:
        "The material matters too. Its resistivity {ρ} says how badly it carries current, and the " +
        "resistance is {ρ} times length divided by area.",
      ask: "Make the wire of copper: set {ρ} to 1.7e-8 Ω m.",
      change: "resistivity",
      to: "1.7e-8",
      reply: (r) =>
        `Only ${say(r.result.resistance, "Ω")}, about 65 times less. That is why cables are copper, ` +
        "and why toasters, which have to get hot, use nichrome.",
    },
    {
      title: "Measuring heat",
      settings: { kind: "thermistor", temperature: "20" },
      say:
        "A thermistor’s resistance depends on its temperature. It shares the 6 V with a fixed " +
        "resistor, and the bigger resistance gets the bigger share. The meter shows the fixed " +
        "one’s share: 2.66 V.",
      ask: "Warm the sensor up: set {T} to 60 °C.",
      change: "temperature",
      to: "60",
      reply: (r) =>
        `The thermistor drops to ${say(r.result.resistance, "Ω")}, so the fixed resistor gets more: ` +
        `${say(r.result.output_voltage!, "V")}. Read the voltage and you know the temperature.`,
    },
    {
      title: "Measuring light",
      settings: { kind: "light", measure: "sensor" },
      say:
        "An LDR does the same with light. The meter is now across the sensor itself, and it shows " +
        "4 V.",
      ask: "Make it darker: set the brightness to 10 lux.",
      change: "brightness",
      to: "10",
      reply: (r) =>
        `In the dark the LDR has ${say(r.result.resistance, "Ω")}, so it takes ` +
        `${say(r.result.output_voltage!, "V")}. A street light can switch on when this voltage ` +
        "gets high enough.",
    },
  ],
};

export const background: Plan<"physics.foundations.background"> = {
  offer: "Measure a radioactive source without being fooled, in 4 short steps.",
  steps: [
    {
      title: "Half, and half again",
      settings: { background_rate: "0", time: "5" },
      say:
        "This source starts at 400 counts a minute. Its half-life {T½} is 5 minutes, so after 5 " +
        "minutes 200 are left.",
      ask: "How many after 10 minutes? Guess, then set {t} to 10.",
      change: "time",
      to: "10",
      reply: (r) =>
        `${num(r.result.counting!.measured)}, not 0. Each half-life takes away half of what is ` +
        "left, not half of what you began with.",
    },
    {
      title: "It never gets quiet",
      settings: {},
      say:
        "A detector also counts radiation from rocks, air and space: the background. Here it adds " +
        "40, so you read 140 when the source gives only 100.",
      ask: "Wait until the source has almost died out: set {t} to 60 minutes.",
      change: "time",
      to: "60",
      reply: (r) =>
        `You still read ${num(r.result.counting!.measured)} a minute. Almost all of it is ` +
        "background. You can measure it like this, or with the source taken away.",
    },
    {
      title: "The wrong half-life",
      settings: {},
      say:
        "Say you forget the background. Your reading falls from 440 to half of that, 220, after " +
        "5.76 minutes, so you would get the half-life wrong.",
      ask: "Take the background away: set it to 0 a minute.",
      change: "background_rate",
      to: "0",
      reply: (r) =>
        `Now the reading halves in ${num(r.result.counting!.naive_half_life!)} minutes, the true ` +
        "half-life. In a real experiment you subtract the background from every reading first.",
    },
    {
      title: "When the product decays too",
      settings: { kind: "chain" },
      say:
        "Often a nucleus decays into one that is radioactive as well: its daughter. Here, after 10 " +
        "minutes, there are 500 daughter nuclei, the most there will ever be.",
      ask: "Give the daughter a much shorter half-life: 1 minute.",
      change: "daughter_half_life",
      to: "1",
      reply: (r) =>
        `Now only about ${num(r.result.chain!.daughter, 2)} are left at 10 minutes. They decay almost as ` +
        "soon as they form, so they can’t pile up.",
    },
  ],
};

export const charges: Plan<"physics.foundations.charges"> = {
  offer: "See how charges push and pull, and what a field is, in 4 short steps.",
  steps: [
    {
      title: "Push or pull",
      settings: {},
      say:
        "Two positive charges push each other apart. Charge 1 is 4 times as big, but both feel the " +
        "same force: 9.99 µN.",
      ask: "Make charge 2 negative: set {q₂} to −1.",
      change: "charge_2",
      to: "-1",
      reply: (r) =>
        `Now they pull each other together, again with ${say(1e6 * r.result.force, "µN")}. The sign ` +
        "changes the direction, not the size.",
    },
    {
      title: "Closer together",
      settings: {},
      say: "Coulomb’s law gives the force: {F} = {k}{q₁}{q₂} ÷ {r}². The distance {r} counts squared.",
      ask: "Halve the distance: set {r} to 3 cm.",
      change: "distance",
      to: "3",
      reply: (r) =>
        `The force is ${say(1e6 * r.result.force, "µN")}, 4 times as big. Half the distance, ` +
        "squared, is a quarter, and you divide by it.",
    },
    {
      title: "Two fields at one place",
      settings: {},
      say:
        "The field at P is the force that 1 C would feel there. Each charge makes its own, and the " +
        "two add up like arrows.",
      ask: "Move P down onto the line between the charges: set {y} to 0.",
      change: "point_y",
      to: "0",
      reply:
        "The field is zero. Here both charges push equally hard, in opposite directions. P is " +
        "closer to the smaller charge, which makes up for its size.",
    },
    {
      title: "Opposite charges",
      settings: { charge_2: "4", point_x: "3", point_y: "0" },
      say: "With two equal charges, the field is zero halfway between them.",
      ask: "Make them opposite: set {q₂} to −4. Is it still zero there?",
      change: "charge_2",
      to: "-4",
      reply: (r) =>
        `No, it is ${Number(r.result.field_strength.toPrecision(3)).toLocaleString("en")} N/C. Charge 1 pushes to the right and charge ` +
        "2 pulls to the right, so the two fields add.",
    },
  ],
};

export const deflection: Plan<"physics.foundations.deflection"> = {
  offer: "See how electric and magnetic fields steer a particle, in 4 short steps.",
  steps: [
    {
      title: "Pulled to one side",
      settings: {},
      say:
        "An electron flies in between two charged plates. The top one is positive and the electron " +
        "is negative, so it is pulled up: 0.791 cm by the time it leaves.",
      ask: "Change the particle to a proton. Which way does it go?",
      change: "particle",
      to: "proton",
      reply: (r) =>
        `Down, but only by ${(-r.result.deflection).toFixed(4)} cm. The force is just as strong, but a ` +
        "proton is about 1800 times as heavy.",
    },
    {
      title: "A stronger field",
      settings: {},
      say:
        "Between the plates the field is the same everywhere: {E} = {V} ÷ {d}. Here that is 200 V " +
        "over 2 cm, or 10,000 V/m.",
      ask: "Raise the voltage: set {V} to 300 V.",
      change: "voltage",
      to: "300",
      reply: (r) =>
        `The pull is 1.5 times as strong, and the electron hits the top plate after ` +
        `${say(r.result.distance, "cm")}.`,
    },
    {
      title: "Less time",
      settings: {},
      say: "The electron is pulled only while it is between the plates, for 3 ns.",
      ask: "Let it fly faster: set {v} to 30 million m/s.",
      change: "speed",
      to: "30",
      reply: (r) =>
        `It bends only ${say(r.result.deflection, "cm")}. It is through in ` +
        `${say(1e9 * r.result.time, "ns")}, and that time counts squared, as in {s} = ½{a}{t}².`,
    },
    {
      title: "Straight through",
      settings: {},
      say:
        "A magnetic field pushes a moving charge too, at right angles to its motion. Pointing into " +
        "the page, it pushes this electron down.",
      ask: "Raise {B} until the electron flies straight.",
      change: "magnetic",
      to: "0.5",
      meets: (_, r) => r.result.outcome === "through" && Math.abs(r.result.deflection) < 0.02,
      reply:
        "The two forces now cancel. That works for one speed only, {v} = {E} ÷ {B}, so these plates " +
        "can pick out particles of that speed.",
    },
  ],
};

export const refraction: Plan<"physics.foundations.refraction"> = {
  offer: "See why light bends in glass, and when it can’t get out, in 4 short steps.",
  steps: [
    {
      title: "Slower means closer",
      settings: { angle: "0" },
      say:
        "The stripes are crests of light. In glass, light travels at two thirds of its speed in air. " +
        "The same number of crests arrive each second, so in the glass they are closer together.",
      ask: "Now let the light arrive at an angle: set {θ₁} to 40.",
      change: "angle",
      to: "40",
      reply: (r) =>
        "One end of each crest enters the glass first and slows down, so the crest turns. The ray " +
        `goes on at ${num(r.result.refracted_angle!)}° to the normal instead of 40°.`,
    },
    {
      title: "How much it bends",
      settings: {},
      say:
        "Snell’s law says how much: {n₁} sin {θ₁} = {n₂} sin {θ₂}. The index {n} says how many times " +
        "slower light is than in a vacuum: 1 for air, 1.5 for glass.",
      ask: "Try diamond: set {n₂} to 2.42.",
      change: "index_2",
      to: "2.42",
      reply: (r) =>
        `The light bends more, to ${num(r.result.refracted_angle!)}°. Its speed is only ` +
        `${num(r.result.speed_2)} × 10⁸ m/s, less than half of that in air.`,
    },
    {
      title: "On the way out",
      settings: { index_1: "1.5", index_2: "1", angle: "20" },
      say:
        "Now the light goes from glass into air. It speeds up, so it bends the other way, away from " +
        "the normal. The ray in the air leans more than the one in the glass.",
      ask: "Raise {θ₁} to 40.",
      change: "angle",
      to: "40",
      reply: (r) =>
        `The ray in the air is at ${num(r.result.refracted_angle!)}° now, close to flat along the glass. ` +
        "It can’t lean further than 90°.",
    },
    {
      title: "Trapped",
      settings: { index_1: "1.5", index_2: "1", angle: "40" },
      say:
        "At a critical angle of 41.8° the ray in the air would lie flat on the boundary. Past that, " +
        "Snell’s law has no answer: no angle has a sine above 1.",
      ask: "Go past it: raise {θ₁} to 50.",
      change: "angle",
      to: "50",
      meets: (_, r) => r.result.total_reflection,
      reply:
        "All of the light is reflected back into the glass. This is total internal reflection. An " +
        "optical fibre uses it to carry your internet as light around corners.",
    },
  ],
};
