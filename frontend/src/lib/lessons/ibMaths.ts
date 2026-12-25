/** Lessons of the IB maths pages built from the kit. */
import type { KitResponses } from "@/lib/foundations/kit/types";
import { money } from "@/lib/foundations/kit/money";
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

export const expectedValue: Plan<"quant.foundations.expected_value"> = {
  offer: "Find out whether a game of chance is worth playing, in 4 short steps.",
  steps: [
    {
      title: "What a prize is worth",
      settings: {},
      say:
        "Half the time you win nothing, sometimes $2 or $5, and 1 time in 20 you win $20. Multiply " +
        "each prize by its chance and add them up: $2.35. That is the expected value, E(X).",
      ask: "A game costs $3. Which price would make it fair?",
      change: "price",
      to: "2.35",
      meets: (_, r) => r.result.fair,
      reply: (r) =>
        `${money(r.parameters.price!)}, exactly what a prize is worth on average. Over many games ` +
        "you neither gain nor lose. That is what fair means here.",
    },
    {
      title: "Luck can fool you",
      settings: { games: "10" },
      say:
        "The computer played 10 games and won $3.40 a game on average, more than the $3 they cost. " +
        "It looks like a good game.",
      ask: "Play 10 other games: set the luck to 2.",
      change: "seed",
      to: "2",
      reply: (r) =>
        `This time it is only ${money(r.result.average)} a game. Ten games are far too few to judge ` +
        "by.",
    },
    {
      title: "Play long enough",
      settings: { games: "10" },
      say: "The game itself hasn’t changed: a prize is still worth $2.35 on average.",
      ask: "Play much longer: set {n} to 5000.",
      change: "games",
      to: "5000",
      reply: (r) =>
        `The average is now ${money(r.result.average)}, very close to $2.35. Luck evens out over ` +
        "many games. That is how a casino can count on its money.",
    },
    {
      title: "One big prize",
      settings: {},
      say: "At $3 a game you lose $0.65 a game on average.",
      ask: "Double the biggest prize: set {x₄} to $40. Is it worth playing now?",
      change: "prize_4",
      to: "40",
      reply: (r) =>
        `On average, yes: you gain ${money(r.result.gain)} a game. But you still win nothing half ` +
        "the time. The gain comes from a prize that you rarely see.",
    },
  ],
};

export const sampling: Plan<"quant.foundations.sampling"> = {
  offer: "Learn how 40 students can speak for 1000, and how they can’t, in 4 short steps.",
  steps: [
    {
      title: "Ask a few",
      settings: {},
      say:
        "The 1000 students of this school sleep 8 hours on average. You ask 40 of them, picked at " +
        "random, and they say 8.24. Other surveys like this one typically miss by 0.217 hours.",
      ask: "Ask 4 times as many: set {n} to 160.",
      change: "sample_size",
      to: "160",
      reply: (r) =>
        `The typical miss is now ${num(r.result.chosen.scatter)} hours, about half. To halve it, ` +
        "you have to ask 4 times as many people.",
    },
    {
      title: "Whoever is easy to find",
      settings: {},
      say:
        "Random means that every student has the same chance of being asked. That is work: you need " +
        "a list of all 1000.",
      ask: "Take the easy way: change the method to convenience.",
      change: "method",
      to: "convenience",
      reply: (r) =>
        `Now the survey says ${num(r.result.sample_mean)} hours. It asked only the youngest, and ` +
        "they sleep longest. An error that always goes the same way is called bias.",
    },
    {
      title: "More of the same",
      settings: { method: "convenience" },
      say: "This survey is 1.5 hours off. Maybe 40 students are too few?",
      ask: "Ask 200 students in the same way: set {n} to 200.",
      change: "sample_size",
      to: "200",
      reply: (r) =>
        `It still says ${num(r.result.sample_mean)} hours instead of 8. Asking more people doesn’t ` +
        "help much if you ask the wrong ones.",
    },
    {
      title: "Some from every year",
      settings: {},
      say:
        "Older students sleep less here, so the mix matters. By luck this random sample has 21 of " +
        "the youngest, where 16 would be their fair share.",
      ask: "Change the method to stratified.",
      change: "method",
      to: "stratified",
      reply: (r) =>
        `Now every year has its share: ${r.result.picked_groups.join(", ")}. The typical miss falls ` +
        `from 0.217 to ${num(r.result.chosen.scatter)} hours. This one says ` +
        `${num(r.result.sample_mean)}, so some luck is left.`,
    },
  ],
};

export const inverseNormal: Plan<"quant.foundations.inverse_normal"> = {
  offer: "Learn to work backwards from a probability, in 4 short steps.",
  steps: [
    {
      title: "From a share to a value",
      settings: {},
      say:
        "Heights have a mean {μ} of 170 cm and a standard deviation {σ} of 8 cm. How tall must you be " +
        "to be taller than 90% of people? The edge moves until 90 of the 100 dots are below it: 180 cm.",
      ask: "Ask for half of them: set {p} to 0.5.",
      change: "probability",
      to: "0.5",
      reply:
        "The edge stops at the mean, 170 cm. The curve is the same on both sides, so half of the " +
        "values are always below the mean.",
    },
    {
      title: "Counting in standard deviations",
      settings: {},
      say:
        "Your calculator’s invNorm turns 0.9 into {z} = 1.28. So the value is 1.28 standard " +
        "deviations above the mean: {x} = {μ} + {z}{σ} = 170 + 1.28 × 8.",
      ask: "Make the heights more spread out: set {σ} to 12.",
      change: "spread",
      to: "12",
      reply: (r) =>
        `x moves to ${num(r.result.high!, 4)}, but {z} is still ${num(r.result.z)}. It depends only on the share.`,
    },
    {
      title: "The middle part",
      settings: { side: "middle", probability: "0.9" },
      say:
        "Now the 90% are in the middle, so 5% are left over on each side. The upper edge has 95% " +
        "below it, not 90%. Forgetting this is a common mistake.",
      ask: "Widen it: set {p} to 0.95.",
      change: "probability",
      to: "0.95",
      reply: (r) =>
        `Both ends are now ${num(r.result.z)} standard deviations from the mean. That 1.96 turns up ` +
        "again and again in statistics.",
    },
    {
      title: "Find the spread",
      settings: { find: "spread" },
      say:
        "Exam questions often hide {σ}. Say 90% of people are below 180 cm and the mean is 170 cm. " +
        "Those 10 cm are 1.28 standard deviations, so one is 10 ÷ 1.28 = 7.8 cm.",
      ask: "What if 180 cm is taller than only 80% of people? Set {p} to 0.8.",
      change: "probability",
      to: "0.8",
      reply: (r) =>
        `{σ} grows to ${num(r.result.spread)} cm. More people are taller than 180 cm now, so the heights ` +
        "must be more spread out.",
    },
  ],
};
