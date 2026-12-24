/** Lessons of the IB maths pages built from the kit. */
import type { KitResponses } from "@/lib/foundations/kit/types";
import { num, percent } from "@/lib/workspace/answers/words";
import type { LessonPlan } from "./types";

type Plan<K extends keyof KitResponses> = LessonPlan<KitResponses[K]>;

export const regression: Plan<"quant.foundations.regression"> = {
  offer: "Learn to spot a link between two things and use it to predict, in 3 short steps.",
  steps: [
    {
      title: "How close to a line?",
      settings: {},
      say:
        "Each point is one student: hours of revision across, test score up. {r} says how close the " +
        "points are to a straight line. 1 is a perfect line, 0 is no line at all. Here {r} is 0.81.",
      ask: "One student gets sick on the day: change the last y value from 70 to 20.",
      change: "y",
      to: "50, 47, 62, 54, 68, 58, 79, 20",
      meets: (_, r) => (r.result.r ?? 1) < 0.5,
      reply: (r) =>
        `{r} drops to ${num(r.result.r ?? 0, 2)}. One odd point is enough to hide the link, so always look ` +
        "at the graph as well.",
    },
    {
      title: "The line of best fit",
      settings: {},
      say:
        "The line keeps the vertical gaps to the points as small as it can. Its equation is y = " +
        "3.60x + 44.8, so each extra hour goes with 3.6 more points.",
      ask: "Predict the score after 7 hours: change the value you know to 7.",
      change: "known",
      to: "7",
      reply: (r) => `3.60 × 7 + 44.8 = ${num(r.result.prediction)} points.`,
    },
    {
      title: "Too far out",
      settings: {},
      say: "The data run from 1 to 8 hours. Inside that range a prediction is a fair guess.",
      ask: "Predict the score after 20 hours. Would you believe it?",
      change: "known",
      to: "20",
      reply: (r) =>
        `${num(r.result.prediction)} points, which a test out of 100 can’t give. Predicting outside the ` +
        "data is called extrapolation, and the line can’t know where it stops being true.",
    },
  ],
};

export const distributions: Plan<"quant.foundations.distributions"> = {
  offer: "See the pattern behind luck, in 4 short steps.",
  steps: [
    {
      title: "Luck, many times",
      settings: { tries: "10" },
      say:
        "One try is 10 coin flips, and you count the heads. Here are the counts of 10 tries. They " +
        "look messy.",
      ask: "Raise the number of tries to 1000.",
      change: "tries",
      to: "1000",
      meets: (v) => v >= 1000,
      reply: (r) =>
        `A shape appears. Of all tries, ${percent(r.result.share, 3)} landed on 4 to 6 heads. The ` +
        `exact chance is ${percent(r.result.probability, 3)}. More tries get you closer to it.`,
    },
    {
      title: "The binomial distribution",
      settings: {},
      say:
        "That shape is the binomial distribution. It needs two numbers: {n} trials, and a chance " +
        "{p} of success in each. The middle is at {n} × {p} = 10 × 0.5 = 5.",
      ask: "Guess on 10 questions with 4 answers each: set {p} to 0.25.",
      change: "chance",
      to: "0.25",
      reply: (r) =>
        `The bars move left, around 10 × 0.25 = ${num(r.result.mean)}. Getting 4 to 6 right now has ` +
        `a chance of only ${percent(r.result.probability, 3)}.`,
    },
    {
      title: "The normal distribution",
      settings: { kind: "normal" },
      say:
        "Now you measure instead of count, such as heights in cm. Most values are near the mean " +
        "{μ}, and fewer are far away. {σ}, the standard deviation, says how spread out they are.",
      ask: "Halve {σ} to 4. What happens to the hill?",
      change: "spread",
      to: "4",
      reply: "It gets narrower and taller, because the values lie closer to the mean.",
    },
    {
      title: "68, 95, 99.7",
      settings: { kind: "normal", low: "162", high: "178" },
      say:
        "162 to 178 is one {σ} on each side of the mean. In any normal distribution 68% of values " +
        "lie that close.",
      ask: "Make {σ} 4, so that the same range is two {σ} on each side.",
      change: "spread",
      to: "4",
      reply: (r) =>
        `${percent(r.result.probability, 3)}. For three {σ} it is 99.7%. IB questions use these ` +
        "three numbers all the time.",
    },
  ],
};

export const probability: Plan<"quant.foundations.probability"> = {
  offer: "Find out what a positive test really means, in 4 short steps.",
  steps: [
    {
      title: "Positive, but ill?",
      settings: {},
      say:
        "The test finds 90% of ill people, but only 1 person in 100 is ill. Of 1,000 people, 9 ill " +
        "ones test positive, and so do 89 healthy ones. So a positive test means a 9.17% chance.",
      ask: "Make the illness common: set {P(A)} to 0.5.",
      change: "base",
      to: "0.5",
      reply: (r) =>
        `The same test now means ${num(100 * r.result.a_given_b)}%. What a clue tells you depends ` +
        "on how common the thing was before.",
    },
    {
      title: "A test that misses nobody",
      settings: {},
      say:
        "{P(B|A)} is the chance of a positive test if you are ill. {P(A|B)} is the chance that you " +
        "are ill if the test is positive. They are easy to mix up: 90% and 9.17%.",
      ask: "Make the test find every ill person: set {P(B|A)} to 1.",
      change: "hit",
      to: "1",
      reply: (r) =>
        `Now {P(A|B)} is ${num(100 * r.result.a_given_b)}%, hardly better. The 89 healthy people ` +
        "with a positive test are still there.",
    },
    {
      title: "Fewer false alarms",
      settings: {},
      say: "Those false alarms are the problem: 9% of a very large healthy group.",
      ask: "Cut them: set {P(B|A′)} to 0.01.",
      change: "false_alarm",
      to: "0.01",
      reply: (r) =>
        `That helps: ${num(100 * r.result.a_given_b)}%. For a rare illness, being right about ` +
        "healthy people matters most.",
    },
    {
      title: "A clue worth nothing",
      settings: { kind: "table" },
      say:
        "Here 37.5% of all people are in A, but 45% of those in B are. So knowing that someone is " +
        "in B changes the chance: A and B are not independent.",
      ask: "Set only in B to 42. What does being in B tell you now?",
      change: "only_b",
      to: "42",
      reply: (r) =>
        `Nothing. ${num(100 * r.result.p_a)}% of all people are in A, and ` +
        `${num(100 * r.result.a_given_b)}% of those in B. That is what independent means.`,
    },
  ],
};
