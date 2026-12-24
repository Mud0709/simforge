/** The lessons of the kinematics page: the five suvat letters, and a throw. */
import type { FoundationsKinematicsResponse } from "@/lib/api/client";
import type { KinematicsKind } from "@/lib/foundations/kinematics/fields";
import { readingText } from "@/lib/workspace/readings";
import type { LessonPlan } from "./types";

type Run = FoundationsKinematicsResponse;

const say = (value: number, unit: string) => readingText({ label: "", value, unit });

/** The standard throw of the projectile steps, which each step then changes. */
const THROW = {
  speed: "20",
  angle_deg: "45",
  height: "0",
  g: "9.81",
  mass: "0.5",
  drag_coefficient: "0",
};

export const KINEMATICS_LESSONS: Record<KinematicsKind, LessonPlan<Run>> = {
  line: {
    tones: { s: "orange", u: "blue", v: "blue", a: "green" },
    offer: "Learn what {s} {u} {v} {a} {t} mean by using them, in 5 short steps.",
    steps: [
      {
        title: "Velocity and displacement",
        settings: { u: "3", a: "0", duration: "5" },
        say:
          "{v} is velocity: how fast it moves, and which way. {s} is displacement: how far it is " +
          "from Start, and on which side. At 3 m/s to the right, 5 s takes it 15 m to the right.",
        ask: "Make {u}, the velocity it starts with, a minus number.",
        change: "u",
        to: "-3",
        meets: (u) => u < 0,
        reply:
          "Minus means left, so {s} is a minus number too. The size of {v} is the speed. Its sign " +
          "is the direction.",
      },
      {
        title: "Acceleration",
        settings: { u: "0", a: "1", duration: "5" },
        say:
          "{a} is how much {v} changes every second. Here {v} grows by 1 m/s each second, so the " +
          "dots, drawn at equal times, get further apart.",
        ask: "It ends at 5 m/s. Change {a} so that it ends faster.",
        change: "a",
        to: "2",
        meets: (a) => a > 1,
        reply: (r) =>
          `Now {v} grows by ${say(r.setup.kind === "line" ? r.setup.a! : 0, "m/s")} every second, ` +
          `so after 5 s it is ${say(r.line!.v_end, "m/s")}.`,
      },
      {
        title: "Slowing down and turning back",
        settings: { u: "4", a: "-2", duration: "5" },
        say:
          "{a} points left while {v} points right, so it slows down, stops for an instant and " +
          "comes back.",
        ask: "Find when it stops: set {t} so that {v} ends at 0.",
        change: "duration",
        to: "2",
        meets: (_, r) => Math.abs(r.line!.v_end) < 1e-9,
        reply:
          "{v} is 0 at 2 s, but {a} is still −2 m/s². That is why it doesn’t stay still: a moment " +
          "later it is moving left.",
      },
      {
        title: "The same motion as graphs",
        settings: { u: "4", a: "-2", duration: "5" },
        say:
          "How steep the {s} graph is gives {v}. How steep the {v} graph is gives {a}. The {s} " +
          "graph is level at 2 s, where {v} is 0.",
        ask: "Set {a} to 0. What happens to the {v} graph?",
        change: "a",
        to: "0",
        reply:
          "It goes flat, because {v} no longer changes. The {s} graph becomes a straight line: it " +
          "moves the same distance every second.",
        show: "graphs",
      },
      {
        title: "The suvat equations",
        settings: { u: "2", a: "3", duration: "1" },
        say:
          "If {a} stays constant and you know three of the five letters, the suvat equations give " +
          "you the other two. For {v}: {v} = {u} + {a}{t} = 2 + 3 × 1 = 5 m/s.",
        ask: "Work out {v} at 4 s on paper. Then set {t} to 4 to check it.",
        change: "duration",
        to: "4",
        reply: (r) =>
          `{v} = 2 + 3 × 4 = ${say(r.line!.v_end, "m/s")}. You have now used all five letters.`,
        show: "formula",
      },
    ],
  },
  projectile: {
    tones: { u: "blue" },
    offer: "See how a throw works, one letter at a time, in 4 short steps.",
    steps: [
      {
        title: "Two motions at once",
        settings: THROW,
        say:
          "Gravity only pulls down. So the ball keeps the same velocity sideways, while its " +
          "vertical velocity changes the whole time.",
        ask: "Fire it straight up: set {θ} to 90°.",
        change: "angle_deg",
        to: "90",
        reply: "Now it has no sideways velocity at all, so it comes down exactly where it started.",
      },
      {
        title: "The launch angle",
        settings: THROW,
        say:
          "{θ} splits the launch speed {u} into a sideways part and an upward part. This throw " +
          "stays up for 2.88 s and lands 40.8 m away.",
        ask: "Set {θ} to 70°. Does it stay up longer? Does it go further?",
        change: "angle_deg",
        to: "70",
        reply: (r) =>
          `More of the speed goes upwards, so it stays up longer, ${say(r.projectile!.time_of_flight, "s")}. ` +
          `Less goes sideways, so it lands closer, at ${say(r.projectile!.range, "m")}.`,
      },
      {
        title: "Gravity",
        settings: THROW,
        say:
          "{g} is how much the vertical velocity changes every second. On Earth it is 9.81 m/s, " +
          "and this throw lands 40.8 m away.",
        ask: "Take the same throw to the Moon.",
        change: "g",
        to: "1.62",
        reply: (r) =>
          `The Moon pulls it down more slowly, so it stays up for ${say(r.projectile!.time_of_flight, "s")} ` +
          `and lands ${say(r.projectile!.range, "m")} away.`,
      },
      {
        title: "The launch height",
        settings: { ...THROW, speed: "10", angle_deg: "0", height: "20" },
        say:
          "{h} is how high it starts. This one is thrown flat, so it begins to fall at once. It " +
          "lands after 2.02 s.",
        ask: "Double {u} to 20 m/s. Does it take longer to land?",
        change: "speed",
        to: "20",
        reply: (r) =>
          `No, it still takes ${say(r.projectile!.time_of_flight, "s")}. Moving sideways doesn’t ` +
          `change how it falls. It only lands further away, at ${say(r.projectile!.range, "m")}.`,
      },
    ],
  },
};
