import type {
  DescriptiveResponse,
  FoundationsCollisionsResponse,
  FoundationsDecayResponse,
  FoundationsGraphingResponse,
  FoundationsGravityResponse,
  FoundationsKinematicsResponse,
  FoundationsShmResponse,
  FoundationsUncertaintyResponse,
  InequalityResponse,
  InterventionResponse,
  MarketResponse,
} from "@/lib/api/client";
import { roundResult } from "@/lib/foundations/uncertainty/fields";
import { readingText } from "../readings";
import type { Answers } from "./types";
import { count, list, percent } from "./words";

export const foundations: Answers = {
  "physics.foundations.kinematics": kinematics,
  "physics.foundations.shm": shm,
  "physics.foundations.gravity": gravity,
  "physics.foundations.collisions": collisions,
  "physics.foundations.decay": decay,
  "physics.foundations.uncertainty": uncertainty,
  "physics.foundations.graphing": graphing,
  "economy.foundations.market": market,
  "economy.foundations.intervention": intervention,
  "economy.foundations.inequality": inequality,
  "quant.foundations.descriptive": descriptive,
};

/** The rounding used by the numbers beside the graph, without padding zeros: 1 × 10⁶. */
const say = (value: number, unit = "", sig = 3) =>
  readingText({ label: "", value, unit }, sig).replace(/\.?0+(?= × )/, "");

/** Two numbers that differ, with as many figures as it takes to show it; null past six. */
function pair(a: number, b: number, text: (v: number, sig: number) => string) {
  for (let sig = 3; sig <= 6; sig++)
    if (text(a, sig) !== text(b, sig)) return [text(a, sig), text(b, sig)] as const;
  return null;
}

/** "$8", "$8.50", "$11.33": to the cent, or finer when `sig` asks for more. */
function money(v: number, sig = 3): string {
  const size = Math.abs(v);
  const text =
    size >= 1e6 || (size > 0 && size < 0.01)
      ? say(size, "", sig)
      : size.toFixed(size < 1000 || sig > 3 ? sig - 1 : 0).replace(/\.0+$/, "");
  return `${v < 0 ? "−" : ""}$${text}`;
}

function kinematics(r: FoundationsKinematicsResponse): string | null {
  const { line, projectile: p, setup } = r;
  if (line && setup.kind === "line") {
    const u = setup.u!;
    const a = setup.a!;
    const time = say(setup.duration!, "s");
    // Rounding can leave 1e-16 m where the object is exactly back at its start.
    const back = Math.abs(line.s_end) <= 1e-9 * line.distance;
    const s = say(back ? 0 : line.s_end, "m");
    if (a === 0)
      return u === 0
        ? "The motion graphs tell you this object never moves. Its velocity is 0 the whole time, so there is no area under the v-t graph and no displacement."
        : `The motion graphs tell you this object moves at a steady ${say(u, "m/s")}. The v-t ` +
            "graph is flat, so its gradient, the acceleration, is 0. The area under it is the " +
            `displacement, ${s} after ${time}.`;
    const gradient = `The gradient of the v-t graph is the acceleration, ${say(a, "m/s²")}.`;
    if (line.turnaround_time != null)
      return (
        "The motion graphs tell you this object slows down, stops for an instant at " +
        `${say(line.turnaround_time, "s")} and comes back. ${gradient} The area under it is the ` +
        `displacement, ${s}, although the object travels ${say(line.distance, "m")} in total.`
      );
    const slowing = u !== 0 && u > 0 !== a > 0;
    const stopped = Math.abs(line.v_end) <= 1e-9 * Math.abs(u);
    const speeds = pair(Math.abs(u), Math.abs(line.v_end), (v, sig) => say(v, "m/s", sig));
    const how = stopped
      ? `slows down and has just stopped after ${time}`
      : `${slowing ? "slows down" : "speeds up"} the whole time` +
        (speeds ? `, from ${speeds[0]} to ${speeds[1]}` : "");
    return (
      `The motion graphs tell you this object ${how}. ${gradient} The area under it is the ` +
      `displacement, ${s}.`
    );
  }
  if (!p || setup.kind !== "projectile") return null;
  const g = say(setup.g!, "m/s");
  const distance = (v: number, sig: number) => say(v, "m", sig);
  const withDrag = p.drag_range != null && p.drag_max_height != null;
  if (p.ux === 0) {
    const tops = withDrag ? pair(p.max_height, p.drag_max_height!, distance) : null;
    return (
      `The motion graphs tell you ${withDrag ? "that, with no air, " : ""}gravity changes the ` +
      `vertical velocity by ${g} every second, on the way up and on the way down. ` +
      (tops
        ? `Air resistance slows it on the way up, so it only reaches ${tops[1]} instead of ${tops[0]}.`
        : "There is no horizontal velocity, so it comes straight back down.")
    );
  }
  const ranges = withDrag ? pair(p.range, p.drag_range!, distance) : null;
  const last = withDrag
    ? ranges
      ? `Air resistance slows it in both directions, so it lands after ${ranges[1]} instead of ${ranges[0]}.`
      : "This much air resistance hardly changes the path."
    : p.uy > 0
      ? `So it climbs for ${say(p.apex_time, "s")} and then falls.`
      : "So it falls faster and faster while moving steadily sideways.";
  return (
    "The motion graphs tell you the horizontal and vertical motions don't affect each other. " +
    `${withDrag ? "With no air, the" : "The"} horizontal velocity stays at ${say(p.ux, "m/s")} ` +
    "because nothing pushes it sideways, while gravity changes the vertical velocity by " +
    `${g} every second. ${last}`
  );
}

function shm({ setup, shm: s }: FoundationsShmResponse): string | null {
  const period = say(s.period, "s");
  if (setup.kind === "spring")
    return (
      `The mass and the spring set the period, ${period} here. A heavier mass takes longer to ` +
      "speed up, and a stiffer spring pulls it back harder. The amplitude makes no difference: " +
      "with a bigger one the mass has further to go, but it goes faster."
    );
  if (s.period_exact == null) return null;
  const longer = s.period_exact / s.period - 1;
  const angle = say(setup.theta0_deg!, "°").replace(" ", "");
  return (
    `The length and gravity set the period, about ${period} here. The mass makes no difference: a ` +
    "heavier bob is pulled harder, but it is harder to move by the same amount. " +
    (longer < 0.001
      ? `At ${angle} the amplitude hardly matters: the exact period is less than 0.1% longer.`
      : longer < 0.01
        ? `At ${angle} the amplitude hardly matters: the exact period is ${percent(longer)} longer.`
        : `But ${angle} is a wide swing, and the exact period is ${percent(longer)} longer than this small-angle formula gives.`)
  );
}

const DAY = 86400;
const YEAR = 365.25 * DAY;
/** A time in the largest unit that keeps it above 1. */
function duration(s: number): string {
  if (s < 120) return say(s, "s");
  if (s < 2 * 3600) return say(s / 60, "minutes");
  if (s < 2 * DAY) return say(s / 3600, "hours");
  return s < 2 * YEAR ? say(s / DAY, "days") : say(s / YEAR, "years");
}

function gravity({ orbit: o, line: l, setup }: FoundationsGravityResponse): string | null {
  if (o && setup.kind === "circular_orbit") {
    const left = o.g_orbit / o.g_surface;
    const strength =
      left > 0.995
        ? "almost the same as at the surface"
        : left > 0.5
          ? `${percent(left)} of its strength at the surface`
          : `${say(1 / left)} times weaker than at the surface`;
    return (
      "Gravity gets weaker with distance: twice as far from the centre, it is 4 times weaker. At " +
      `this orbit it is ${say(o.g_orbit, "N/kg")}, ${strength}. That pull bends the satellite's ` +
      `path into a circle, once round every ${duration(o.period)}.`
    );
  }
  if (!l || setup.kind !== "field_on_line") return null;
  const m1 = setup.m1!;
  const m2 = setup.m2!;
  const [near, far] = m1 > m2 ? [2, 1] : [1, 2];
  if (!l.null_between_surfaces)
    return (
      `Gravity gets weaker with distance, but body ${far} is so heavy that its pull is the ` +
      `stronger one all the way to body ${near}'s surface. There is no point in the space ` +
      "between them where the two pulls cancel."
    );
  const at = `Here that is ${say(l.null_point, "m")} from body 1's centre`;
  const first =
    "Gravity gets weaker with distance, so somewhere between two bodies their pulls cancel.";
  if (m1 === m2)
    return `${first} ${at}, exactly halfway, because the two bodies have the same mass.`;
  const ratio = Math.sqrt(Math.max(m1, m2) / Math.min(m1, m2));
  return (
    `${first} ${at}. ` +
    (ratio < 1.05
      ? `It is a little closer to body ${near}`
      : `It is ${say(ratio, "", 2)} times further from body ${far} than from body ${near}`) +
    `, because body ${near} has less mass and pulls less at the same distance.`
  );
}

function collisions(r: FoundationsCollisionsResponse): string | null {
  const [one, two] = r.bodies;
  if (!one || !two) return null;
  const J = (v: number) => say(v, "J");
  const { ke_before: before, ke_after: after } = r;
  const change = Math.abs(r.ke_change);
  const scale = r.bodies.reduce((sum, b) => sum + Math.hypot(...b.p_before), 0);
  if (r.impulse_magnitude <= 1e-12 * scale)
    return "The energy goes nowhere here, because the bodies never push on each other. Both velocities stay the same, so nothing collides and nothing explodes.";
  if (r.outcome === "explosion") {
    const start =
      "In an explosion the energy goes into the motion: " +
      `${J(change)} of stored energy becomes kinetic energy. `;
    const same = "Total momentum is the same before and after, as in a collision.";
    if (r.setup.kind !== "explosion_1d" || r.setup.u !== 0) return start + same;
    if (one.mass === two.mass)
      return `${start}The parts have the same mass, so they get half each. ${same}`;
    const light = one.mass < two.mass ? one : two;
    return (
      `${start}The parts push each other equally hard, so the lighter one leaves faster and ` +
      `takes ${J(light.ke_after)} of it. ${same}`
    );
  }
  if (
    r.setup.kind === "collision_2d" &&
    (r.outcome === "inelastic" || r.outcome === "energy_gained") &&
    change <= 1e-3 * before
  )
    return (
      "Almost all the energy in this collision stays as kinetic energy. The total changes by " +
      `only ${J(change)} out of ${J(before)}, which may just be rounding in the velocities you typed.`
    );
  if (r.outcome === "elastic") {
    const moved = two.ke_after - two.ke_before;
    const passed =
      Math.abs(moved) > 1e-9 * before
        ? `body ${moved > 0 ? 1 : 2} passes ${J(Math.abs(moved))} to body ${moved > 0 ? 2 : 1}, but the total doesn't change`
        : "each body even keeps the energy it had";
    return (
      `The energy in this collision all stays as kinetic energy: ${J(before)} before and ` +
      `${J(after)} after. It is an elastic collision, so ${passed}.`
    );
  }
  if (r.outcome === "energy_gained")
    return (
      `The energy in this collision goes up: there is ${J(change)} more kinetic energy after than ` +
      "before. Two bodies can't do that just by hitting each other, so something stored, such as " +
      "a squashed spring, must have released it. If you didn't mean that, check body 1's velocity after."
    );
  // Rounding can leave 1e-32 J where the two momenta cancel and both bodies stop.
  const all = after <= 1e-12 * before;
  const lost = `${all ? `all ${J(before)}` : `${J(change)} of the ${J(before)}`} of kinetic energy`;
  const start =
    `In this collision ${lost} goes into other forms, which in a real ` +
    "crash means heat, sound and bent metal. ";
  if (r.outcome === "perfectly_inelastic")
    return (
      start +
      (all
        ? "The bodies stick together and stop dead, because their momenta were equal and opposite."
        : "The bodies stick together, which is the most energy a collision can lose while keeping its momentum.")
    );
  return `${start}Total momentum is the same before and after.`;
}

function decay({ parameters: p, decay: d }: FoundationsDecayResponse): string | null {
  const n0 = p.n0!;
  const nuclei = count(n0, "nucleus", "nuclei");
  const read = d.estimates.find((e) => e.method === "first_run")?.value;
  const unit = "time units";
  const run =
    read == null
      ? `In run 1 there were still ${d.first_run_final.toLocaleString("en")} left at the end, so it never got down to half.`
      : `Run 1 gives a half-life of ${say(read, unit)}, and the true value is ${say(p.half_life!, unit)}.`;
  if (n0 < 100)
    return (
      `Random decays don't give a steady half-life when you start with only ${nuclei}. When each ` +
      `one goes is luck, and that is too few for the luck to even out. ${run}`
    );
  return (
    `Random decays give a ${n0 < 1000 ? "fairly " : ""}steady half-life because there are ` +
    `${nuclei}, and the luck evens out. Nobody can say which one goes next, but about half of ` +
    `those left go in each half-life. ${run}`
  );
}

function uncertainty({ parameters: p, result: u }: FoundationsUncertaintyResponse): string | null {
  const op = p.operation!;
  // For sums and a power of 1 the IB rule is exact, whatever rounding leaves in ib_gap.
  const exact = op === "add" || op === "subtract" || (op === "power" && p.exponent === 1);
  const size = op === "add" || op === "subtract" ? Math.abs(p.a!) + Math.abs(p.b!) : 0;
  const value = Math.abs(u.value) <= 1e-12 * size ? 0 : u.value;
  const shown = exact ? null : pair(u.ib_absolute, u.exact_deviation, (v, sig) => say(v, "", sig));
  const ib = shown?.[0] ?? say(u.ib_absolute);
  const start = `The answer, ${say(value, "", 6)}, could be off by ${exact ? "" : "about "}${ib} either way`;
  const worst = exact
    ? `${start}. That is the IB rule, and here it is exactly the worst case, with both measurements wrong by their full uncertainty. `
    : shown
      ? `${start}, by the IB rule. The rule is an approximation, and the true worst case is more, ${shown[1]}. `
      : `${start}, by the IB rule. The true worst case is the same to 6 figures. `;
  const power = exact && op === "power";
  const lead = power
    ? `${start}. That is the IB rule, and here it is exactly the worst case. `
    : worst;
  if (p.error_shape === "normal" && u.mc_max_deviation > u.exact_deviation)
    return (
      `${lead}But you chose a normal shape, where Δ isn't a limit, so some answers in the ` +
      `random sample were further out, by up to ${say(u.mc_max_deviation)}.`
    );
  return `${lead}Most answers are closer: the random sample's standard deviation is ${say(u.mc_sd)}.`;
}

function graphing({ result: g }: FoundationsGraphingResponse): string | null {
  const { max_line: hi, min_line: lo, least_squares: best } = g;
  if (!hi || !lo)
    return "You can't be sure of this gradient, because no straight line passes through every error bar. Either a point is wrong, the error bars are too small, or the points don't follow a straight line. The dotted lines are only a rough guide.";
  const range = pair(lo.gradient, hi.gradient, (v, sig) => say(v, "", sig));
  if (!range)
    return `You can be sure of this gradient to 6 figures if the error bars are right: it is ${say(best.gradient, "", 6)}. Only one straight line fits through every bar.`;
  const falling = hi.gradient < 0;
  const names =
    lo.gradient > 0 || falling
      ? "Those are the shallowest and steepest straight lines through every bar."
      : "Those are the lowest and highest gradients of any straight line through every bar, so you can't even say whether y goes up or down.";
  const written = roundResult(best.gradient, g.gradient_uncertainty);
  const [a, b] = falling ? [range[1], range[0]] : range;
  const start = `You can be sure the gradient is between ${a} and ${b}, as long as the error bars are right. ${names} `;
  if (!g.ls_fits_all)
    return `${start}The best-fit line misses at least one bar, so look at that point again.`;
  return (
    `${start}The best-fit line lies between them` +
    (written ? `, so you would write ${written[0].replace("-", "−")} ± ${written[1]}.` : ".")
  );
}

function market({ parameters, before: b, after: a, at_price: at }: MarketResponse): string | null {
  const demand = parameters.demand_shift!;
  const supply = parameters.supply_shift!;
  const [p0, p1] = [b.equilibrium_price, a.equilibrium_price];
  if (demand === 0 && supply === 0)
    return (
      `Nothing moved the price: demand and supply didn't shift, so it stays at ${money(p1)}. ` +
      (at.situation === "equilibrium"
        ? "At that price buyers want exactly as much as sellers offer."
        : `At ${money(at.price)}, the price you chose to look at, there is a ${at.situation} of ` +
          `${say(Math.abs(at.excess_demand), "units")}.`)
    );
  const quantity = pair(b.equilibrium_quantity, a.equilibrium_quantity, (v, sig) =>
    say(v, "", sig),
  );
  const more = a.equilibrium_quantity > b.equilibrium_quantity;
  if (demand === supply)
    return (
      `Demand and supply shifted ${demand > 0 ? "right" : "left"} by the same amount, so the price ` +
      `ends where it started, at ${money(p1)}. Buyers there still want as much as sellers offer.` +
      (quantity ? ` Only the quantity changed, from ${quantity[0]} to ${quantity[1]} units.` : "")
    );
  const up = demand > supply;
  const prices = pair(p0, p1, (v, sig) => money(v, sig));
  const moved = prices ? `from ${prices[0]} to ${prices[1]}` : "by a tiny amount";
  const why = up
    ? "At the old price buyers now want more than sellers offer, so the price has to be higher for the two to match."
    : "At the old price sellers now offer more than buyers want, so the price has to be lower for the two to match.";
  const traded = quantity
    ? ` The quantity ${up === more ? "also " : ""}${more ? "goes up" : "goes down"}, from ${quantity[0]} to ${quantity[1]} units.`
    : "";
  const way = up ? "up" : "down";
  if (supply === 0)
    return `${demand > 0 ? "More" : "Less"} demand moved the price ${way}, ${moved}. ${why}${traded}`;
  if (demand === 0)
    return `${supply > 0 ? "More" : "Less"} supply moved the price ${way}, ${moved}. ${why}${traded}`;
  if (demand > 0 !== supply > 0)
    return `Demand and supply both moved the price ${way}, ${moved}. ${why}${traded}`;
  const bigger = Math.abs(demand) > Math.abs(supply) ? "demand" : "supply";
  return (
    `Demand and supply pulled the price in opposite directions, and ${bigger} won because it ` +
    `shifted further: the price goes ${way}, ${moved}. Both curves shifted ` +
    `${demand > 0 ? "right" : "left"}, so the quantity goes ${more ? "up" : "down"} whichever one wins` +
    (quantity ? `, from ${quantity[0]} to ${quantity[1]} units.` : ".")
  );
}

/** Who carries more of a tax, and the word for why. */
function burden(r: InterventionResponse): string {
  const share = r.incidence?.consumer_share;
  if (share == null || Math.abs(share - 0.5) < 0.005) return "";
  return share > 0.5
    ? ", as demand is less elastic than supply"
    : ", as supply is less elastic than demand";
}

function intervention(r: InterventionResponse): string | null {
  const { before: b, after: a } = r;
  const { kind } = r.summary;
  const free = money(b.consumer_price);
  if (!r.binding) {
    const max = kind === "price_ceiling";
    if (kind === "minimum_wage")
      return (
        `Nobody gains or loses from this minimum wage. The free-market wage, ${free}, is already ` +
        `at least that high, so nothing changes. It only does something if you set it above ${free}.`
      );
    return (
      `Nobody gains or loses from this ${max ? "maximum" : "minimum"} price. The free-market ` +
      `price, ${free}, is already allowed, so nothing changes. The limit only does something if ` +
      `you set it ${max ? "below" : "above"} ${free}.`
    );
  }
  const buyers = a.consumer_surplus - b.consumer_surplus;
  const sellers = a.producer_surplus - b.producer_surplus;
  const gov = a.government_balance;
  const abs = (v: number) => money(Math.abs(v));
  // A loss this far below the market's size is rounding, not welfare.
  const waste = a.deadweight_loss > 1e-9 * b.total_welfare ? money(a.deadweight_loss) : null;
  const unit = (from: number, to: number) => abs(to - from);
  if (kind === "minimum_wage" && -a.excess_demand < 1e-3 * a.quantity_supplied)
    return (
      "Almost nobody gains or loses from this minimum wage, because it is only just above the " +
      `free-market wage, ${free}. Nearly everyone who wants a job still has one.`
    );
  if (kind === "minimum_wage") {
    const even = Math.abs(sellers) <= 1e-9 * b.total_welfare;
    const effect = even
      ? "break even at best"
      : sellers > 0
        ? `gain at most ${abs(sellers)}`
        : `lose at least ${abs(sellers)}`;
    return (
      `Employers lose ${abs(buyers)} from this minimum wage, and workers as a group ${effect}. ` +
      `Those with a job earn ${unit(b.consumer_price, a.consumer_price)} more, but employers hire ` +
      `${say(a.quantity_traded)} people when ${say(a.quantity_supplied)} want a job, so ` +
      `${say(-a.excess_demand)} go without.` +
      (waste ? ` At least ${waste} of welfare is lost.` : "")
    );
  }
  if (kind === "tax" || kind === "percentage_tax")
    return (
      `Buyers and sellers both lose from this tax, and the government gains ${abs(gov)}` +
      (kind === "percentage_tax"
        ? `, ${unit(a.producer_price, a.consumer_price)} per unit. `
        : ". ") +
      `Buyers ` +
      `pay ${unit(b.consumer_price, a.consumer_price)} more per unit and sellers keep ` +
      `${unit(b.producer_price, a.producer_price)} less${burden(r)}.` +
      (waste
        ? ` Together they lose ${waste} more than the government gets, because fewer units are traded: that is the welfare loss.`
        : "")
    );
  if (kind === "subsidy")
    return (
      `Buyers and sellers both gain from this subsidy, and the government loses the ${abs(gov)} ` +
      `it pays out. Buyers pay ${unit(b.consumer_price, a.consumer_price)} less per unit and ` +
      `sellers keep ${unit(b.producer_price, a.producer_price)} more.` +
      (waste
        ? ` It costs ${waste} more than they gain, because the extra units cost more to make than they are worth to buyers.`
        : "")
    );
  const lost = waste ? ` ${waste} of welfare is lost.` : "";
  if (kind === "price_ceiling") {
    const even = Math.abs(buyers) <= 1e-9 * b.total_welfare;
    const effect = even
      ? "break even at best"
      : buyers > 0
        ? `gain at most ${abs(buyers)}`
        : `lose at least ${abs(buyers)}`;
    return (
      `Sellers lose ${abs(sellers)} from this maximum price, and buyers as a group ` +
      `${effect}. Those who still ` +
      `get the good pay less, but there is a shortage of ${say(a.excess_demand, "units")}, so some ` +
      `buyers go without.${lost}`
    );
  }
  return (
    `Sellers gain ${abs(sellers)} from this minimum price. Buyers lose ${abs(buyers)} because they ` +
    `pay more and buy less, and the government pays ${abs(gov)} for the ` +
    `${say(-a.excess_demand, "units")} nobody else buys.${lost}`
  );
}

function inequality(r: InequalityResponse): string | null {
  const gini = (v: number, sig = 3) => say(v, "", sig);
  const t = r.parameters.tax_rate!;
  if (r.parameters.bands && r.gini_before > 0) return banded(r);
  if (r.gini_before === 0)
    return "There is no gap for taxes to close: every group has the same income, so the Gini coefficient is 0. A tax paid back equally takes and gives everyone the same.";
  const before = gini(r.gini_before);
  if (t === 0)
    return `With no tax, nothing closes the gap, and the Gini coefficient stays at ${before}. There is no money to pay back to anyone.`;
  if (!r.shares_change)
    return (
      `This tax doesn't close the gap at all: the Gini coefficient stays at ${before}. Everyone ` +
      "loses the same percentage of their income, so everyone's share of the total is the same as " +
      "before. What would close it is paying the money back in equal amounts."
    );
  const shown = pair(r.gini_before, r.gini_after, gini);
  const poor = r.groups[0]!;
  const share = pair(poor.share_before, poor.share_after, (v, sig) => `${say(v * 100, "", sig)}%`);
  if (!shown || !share)
    return `This tax hardly closes the gap: the Gini coefficient stays at about ${before}. Very little money moves from one group to another.`;
  return (
    `This tax closes ${percent(1 - r.gini_after / r.gini_before)} of the gap: the Gini coefficient ` +
    `falls from ${shown[0]} to ${shown[1]}. The tax takes the same percentage from everyone, so ` +
    "it is the equal payment back that does it, because it means most to the poorest. Their share " +
    `of income goes from ${share[0]} to ${share[1]}.`
  );
}

/** Tax bands: what the richest and poorest groups pay, on average and on their last unit. */
function banded(r: InequalityResponse): string {
  const share = (v: number) => `${say(v * 100)}%`;
  const [poor, rich] = [r.groups[0]!, r.groups.at(-1)!];
  if (r.tax_revenue === 0)
    return "This tax doesn't close the gap at all, because it takes nothing: either every group is under the tax-free income or the rates are 0.";
  const shown = pair(r.gini_before, r.gini_after, (v, sig) => say(v, "", sig));
  const start =
    r.shares_change && shown
      ? `This tax closes ${percent(1 - r.gini_after / r.gini_before)} of the gap: the Gini ` +
        `coefficient falls from ${shown[0]} to ${shown[1]}. `
      : "This tax hardly changes the gap. ";
  const { allowance = 0, higher_from = 0 } = r.parameters.bands!;
  const higher = rich.income_before > higher_from;
  const [average, last] = [
    share(rich.average_tax_rate!),
    share(higher ? rich.marginal_tax_rate : r.parameters.tax_rate!),
  ];
  const why = higher
    ? `the higher rate is only for the part of its income above ${say(higher_from)}`
    : `the first ${say(allowance)} of its income is not taxed`;
  return (
    start +
    (average === last
      ? `The richest group pays ${average} of its income in tax`
      : `The richest group pays ${average} of its income in tax, not ${last}: ${why}`) +
    (poor.average_tax_rate == null
      ? "."
      : `. The poorest group pays ${share(poor.average_tax_rate)}.`)
  );
}

function descriptive(r: DescriptiveResponse): string | null {
  const story = typicalValue(r);
  const { scale: a, shift: b } = r;
  if (a === 1 && b === 0) return story;
  // Exact rules: the mean of ax + b is a(mean) + b, and σ becomes |a|σ.
  const signed = (v: number) => say(v, "", 6);
  const did =
    a === 1
      ? `${b > 0 ? "Adding" : "Subtracting"} ${signed(Math.abs(b))}`
      : `Multiplying by ${signed(a)}` +
        (b === 0 ? "" : ` and ${b > 0 ? "adding" : "subtracting"} ${signed(Math.abs(b))}`);
  const spread =
    Math.abs(a) === 1
      ? "leaves the spread the same"
      : `multiplies the spread by ${signed(Math.abs(a))}`;
  return (
    `${story} ${did} turns the mean into ${say(r.transformed.mean, "", 4)} and ${spread}` +
    `${b === 0 ? "" : ", because adding or subtracting moves every value equally"}.`
  );
}

function typicalValue(r: DescriptiveResponse): string {
  if (r.range === 0)
    return `The typical value is ${say(r.median, "", 6)} and nothing stands out, because all ${r.n} values are the same.`;
  const out = r.ib.outliers;
  const typical = `The typical value here is ${say(r.median, "", 4)}, the median`;
  const means = pair(r.median, r.mean, (v, sig) => say(v, "", sig));
  const mean = say(r.mean, "", 4);
  if (out.length === 0)
    return (
      `${typical}, and nothing stands out: no value is far enough from the rest to be an outlier. ` +
      (means
        ? `The mean is ${r.mean > r.median ? "higher" : "lower"}, ${means[1]}, because the ` +
          `${r.mean > r.median ? "high" : "low"} values are further from the middle overall.`
        : `The mean is ${mean} too, because the values balance around the middle.`)
    );
  const repeated = new Set(out).size < out.length;
  const named = out.length <= 3 && !repeated;
  const who = named
    ? `${list(out.map((v) => say(v, "", 6)))} ${out.length === 1 ? "stands" : "stand"} out`
    : `${count(out.length, "value")} stand out`;
  const inside = r.sorted_values.filter((v) => !out.includes(v));
  const without = inside.reduce((sum, v) => sum + v, 0) / inside.length;
  const both = pair(r.mean, without, (v, sig) => say(v, "", sig));
  const rule =
    out.length === 1
      ? "It is more than 1.5 × IQR beyond the quartiles, which makes it an outlier."
      : "They are more than 1.5 × IQR beyond the quartiles, which makes them outliers.";
  return (
    `${typical}, and ${who}. ${rule} ` +
    (both
      ? `Take ${out.length === 1 ? "it" : "them"} out and the mean goes from ${both[0]} to ${both[1]}.`
      : `The mean is ${mean} with or without ${out.length === 1 ? "it" : "them"}.`)
  );
}
