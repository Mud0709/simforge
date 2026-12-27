/** Lessons of the IB economics pages built from the kit. */
import { money } from "@/lib/foundations/kit/money";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { num, percent } from "@/lib/workspace/answers/words";
import type { LessonPlan } from "./types";

type Plan<K extends keyof KitResponses> = LessonPlan<KitResponses[K]>;

export const adAs: Plan<"economy.foundations.ad_as"> = {
  offer: "See what moves a whole country’s output and prices, in 4 short steps.",
  steps: [
    {
      title: "Demand for everything",
      settings: { government_change: "0" },
      say:
        "The demand curve adds up all spending in a country: households, firms, the government and " +
        "exports minus imports. Where it meets supply, you read off output and the price level.",
      ask: "Let the government spend $50 billion more.",
      change: "government_change",
      to: "50",
      reply: (r) =>
        `Demand moves right and output rises by $${num(r.result.output_change)} billion. Prices ` +
        "don’t move, because many workers and machines were still unused.",
    },
    {
      title: "Running out of workers",
      settings: { government_change: "50" },
      say:
        "Supply is flat while a lot is unused. Closer to full employment it slopes up: firms have " +
        "to compete for workers and materials, so costs rise.",
      ask: "Spend $150 billion instead. Do prices still stay put?",
      change: "government_change",
      to: "150",
      reply: (r) =>
        `No, prices rise by ${percent(r.result.inflation)}. So output rises by only ` +
        `$${num(r.result.output_change)} billion, less than the government spent.`,
    },
    {
      title: "When costs jump",
      settings: { government_change: "0", supply_model: "neoclassical" },
      say:
        "This is the other model in the IB course. In the short run supply slopes up. In the long " +
        "run output returns to what the country can make: the vertical line.",
      ask: "Oil gets expensive: set the rise in firms’ costs to 10.",
      change: "cost_shock",
      to: "10",
      reply: (r) =>
        `Supply moves left. Prices rise by ${percent(r.result.inflation)} while output falls by ` +
        `$${num(-r.result.output_change)} billion. Both get worse at once: stagflation.`,
    },
    {
      title: "Growing for good",
      settings: { government_change: "0", supply_model: "neoclassical" },
      say:
        "Potential output is what the country can make at full employment, when the only people " +
        "without a job are the natural rate: structural, seasonal and frictional. Better schools, machines and technology raise it.",
      ask: "Raise potential output by $100 billion.",
      change: "potential_change",
      to: "100",
      reply:
        "Supply moves right: more output and lower prices together. More spending can’t do both.",
    },
  ],
};

export const exchangeRate: Plan<"economy.foundations.exchange_rate"> = {
  offer: "Find out why a currency gets stronger and who gains from it, in 4 short steps.",
  steps: [
    {
      title: "The price of a pound",
      settings: { demand_shift: "0" },
      say:
        "An exchange rate is a price: here one pound costs $1.25. It is set like any other price, " +
        "where the pounds people want to buy match the pounds on offer.",
      ask: "Tourists plan trips to London and need pounds. Raise the extra pounds wanted.",
      change: "demand_shift",
      to: "128",
      meets: (v) => v > 0,
      reply: (r) =>
        `More buyers push the price up: one pound now costs ${money(r.result.rate_after)}. The ` +
        "pound has appreciated.",
    },
    {
      title: "Buying from abroad",
      settings: { demand_shift: "0" },
      say: "To buy American goods, people in Britain need dollars. They get them by selling pounds.",
      ask: "They want more American goods. Raise the extra pounds offered.",
      change: "supply_shift",
      to: "128",
      meets: (v) => v > 0,
      reply: (r) =>
        `More pounds on offer make each one cheaper: ${money(r.result.rate_after)}. The pound has ` +
        "depreciated.",
    },
    {
      title: "Who gains",
      settings: {},
      say:
        "The pound went up from $1.25 to $1.35. So a £20 British good now costs an American $27 " +
        "instead of $25. British exporters lose customers.",
      ask: "Weaken the pound: set the extra pounds wanted to a minus number.",
      change: "demand_shift",
      to: "-128",
      meets: (v) => v < 0,
      reply: (r) =>
        `Now it costs them ${money(r.result.export_price_after)}, so exporters gain. But a $50 ` +
        `American good costs £${money(r.result.import_price_after).slice(1)} instead of £40, so ` +
        "buyers in Britain lose.",
    },
    {
      title: "Holding the rate still",
      settings: {},
      say:
        "Some countries don’t let the rate move. Their central bank buys or sells its own currency " +
        "until the market stays at the rate it chose.",
      ask: "Keep the extra demand and change the system to fixed.",
      change: "system",
      to: "fixed",
      reply: (r) =>
        `The pound stays at ${money(r.result.rate_after)}. To keep it there, the bank has to sell ` +
        `£${num(Math.abs(r.result.bank_buys))} million every day.`,
    },
  ],
};

export const externalities: Plan<"economy.foundations.externalities"> = {
  offer: "See why a market can make too much of something harmful, in 4 short steps.",
  steps: [
    {
      title: "The cost nobody pays",
      settings: {},
      say:
        "A factory pollutes. Each unit does $3 of harm to people who neither make it nor buy it. " +
        "The factory doesn’t pay for that, so the market makes 600 units. For everyone together, " +
        "500 would be best.",
      ask: "Set the harm per unit to $6. What happens to the best quantity?",
      change: "external_amount",
      to: "6",
      reply: (r) =>
        `It falls to ${num(r.result.best.quantity)}, but the market still makes ` +
        `${num(r.result.after.quantity)}. The welfare lost grows from $150 to ` +
        `${money(r.result.after.welfare_loss)}.`,
    },
    {
      title: "Making the maker pay",
      settings: {},
      say:
        "The shaded triangle is the welfare lost: units that cost everyone together more than they " +
        "are worth to the buyer.",
      ask: "Make firms pay for the harm: choose a tax. It starts at $3 a unit.",
      change: "policy",
      to: "tax",
      reply: (r) =>
        `The tax equals the harm, so firms now count it. They make ${num(r.result.after.quantity)}, ` +
        "the best quantity, and no welfare is lost.",
    },
    {
      title: "Too much of a good thing",
      settings: { policy: "tax" },
      say: "A $3 tax reaches the best quantity.",
      ask: "Would a bigger tax be even better? Set its size to $6.",
      change: "policy_rate",
      to: "6",
      reply: (r) =>
        `No. Only ${num(r.result.after.quantity)} are made, too few, and ` +
        `${money(r.result.after.welfare_loss)} of welfare is lost. That is as bad as no tax.`,
    },
    {
      title: "Goods that help others",
      settings: { externality: "positive_consumption" },
      say:
        "A vaccine also protects people who didn’t get one. Buyers don’t count that, so the market " +
        "sells 600 when 700 would be best.",
      ask: "Get more people to buy it: choose a subsidy.",
      change: "policy",
      to: "subsidy",
      reply: (r) =>
        `The government pays part of the price, so ${num(r.result.after.quantity)} are bought: the ` +
        "best quantity.",
    },
  ],
};

export const trade: Plan<"economy.foundations.trade"> = {
  offer: "See who wins and who loses when a country trades, in 4 short steps.",
  steps: [
    {
      title: "A cheaper world",
      settings: { world_price: "8" },
      say:
        "Without trade, buyers and firms at home settle on $8. The world price is $8 too, so there " +
        "is no reason to trade.",
      ask: "The rest of the world gets better at making it. Lower the world price to $5.",
      change: "world_price",
      to: "5",
      reply: (r) =>
        `At home people now buy ${num(r.result.after.bought)}, but home firms make only ` +
        `${num(r.result.after.made)}. The other ${num(r.result.after.imports)} are imports.`,
    },
    {
      title: "A tariff",
      settings: {},
      say:
        "Buyers gain from the low price and home firms lose. A tariff is a tax on imports, meant to " +
        "protect those firms.",
      ask: "Choose a tariff on imports. It starts at $1 a unit.",
      change: "policy",
      to: "tariff",
      reply: (r) =>
        `Everyone at home now pays ${money(r.result.after.buyers_pay)}. Home firms make ` +
        `${num(r.result.after.made)} instead of 300, and imports fall to ` +
        `${num(r.result.after.imports)}.`,
    },
    {
      title: "What it costs",
      settings: { policy: "tariff" },
      say:
        "Home firms gain $350 and the government collects $300. But buyers lose $725. So the " +
        "country as a whole is $75 worse off.",
      ask: "Double the tariff to $2. Does the loss double?",
      change: "tariff",
      to: "2",
      reply: (r) =>
        `No, it is 4 times as big: ${money(r.result.free_trade.welfare - r.result.after.welfare)}. ` +
        "Both sides of the lost triangles grow.",
    },
    {
      title: "A quota",
      settings: { policy: "tariff", tariff: "2" },
      say:
        "This tariff leaves 150 imports at a price of $7. A quota limits imports directly: only " +
        "this many units may come in.",
      ask: "Change the protection to an import quota of 150 units. Who gets the extra money now?",
      change: "policy",
      to: "quota",
      reply: (r) =>
        `The price is ${money(r.result.after.buyers_pay)} again, but the ` +
        `${money(r.result.quota_rent)} the government collected now goes to the sellers abroad.`,
    },
  ],
};

export const gdp: Plan<"economy.foundations.gdp"> = {
  offer: "Check whether a country really got richer, in 3 short steps.",
  steps: [
    {
      title: "More, or only more expensive?",
      settings: {},
      say:
        "GDP is the value of everything a country makes in a year. It grew by 6% here. But prices " +
        "rose by 4%, so most of that is only higher prices. Without them, real GDP grew by 1.92%.",
      ask: "Suppose prices hadn’t moved: set the GDP deflator in year 2 to 100.",
      change: "deflator_2",
      to: "100",
      reply: (r) =>
        `Now all ${percent(r.result.growth.real_gdp)} is real: the country made that much more.`,
    },
    {
      title: "Shared by more people",
      settings: {},
      say:
        "Real GDP grew by 1.92%, but the population grew by 3%. Per person it fell from $10,000 to " +
        "$9895. The country got richer, its people didn’t.",
      ask: "Keep the population at 50 million in year 2.",
      change: "population_2",
      to: "50",
      reply: (r) =>
        `Each person’s share is now ${money(r.result.year_2.real_gdp_per_person)}, more than the ` +
        "$10,000 before.",
    },
    {
      title: "How inflation is measured",
      settings: {},
      say:
        "A price index follows what households buy, and counts each thing by its share of their " +
        "spending. Food is 20% of it and got 8% dearer, which adds 0.2 × 8 = 1.6 points. All " +
        "together, inflation is 3.95%.",
      ask: "Double the price rise of food to 16%. Does inflation double?",
      change: "food_rise",
      to: "16",
      reply: (r) =>
        `No, it rises to ${percent(r.result.inflation, 3)}. Food is only a fifth of spending, so 8 ` +
        "points more on food add 1.6 points.",
    },
  ],
};

export const monetaryPolicy: Plan<"economy.foundations.monetary_policy"> = {
  offer: "See how a central bank steers a whole country with one number, in 5 short steps.",
  steps: [
    {
      title: "Cheaper loans",
      settings: { rate_change: "0" },
      say:
        "The central bank sets the interest rate, now 5%. That is the price of a loan. The " +
        "country makes $935 billion a year.",
      ask: "Cut the rate by 1 point: set {Δi} to −1.",
      change: "rate_change",
      to: "-1",
      reply: (r) =>
        "This is expansionary policy. Loans get cheaper, so households and firms borrow and spend " +
        `$${num(r.result.consumption_change + r.result.investment_change)} billion more. Demand ` +
        `moves right and output rises to $${num(r.result.after.output)} billion.`,
    },
    {
      title: "Closing the gap",
      settings: {},
      say:
        "This country could make $1000 billion at full employment. It makes $960 billion. The " +
        "$40 billion between them is a recessionary gap: too many people are out of work.",
      ask: "Cut the rate further, until the gap is closed.",
      change: "rate_change",
      to: "-2.6",
      meets: (_, r) => Math.abs(r.result.after.output_gap) < 0.5,
      reply: (r) =>
        `At ${num(r.result.money_after.interest_rate)}% output reaches $1000 billion. Prices rose ` +
        `by ${percent(r.result.inflation)} on the way. Cutting further would only push prices up.`,
    },
    {
      title: "Too much spending",
      settings: { spending: "1100", rate_change: "0" },
      say:
        "Now people want to spend more than the country can make. Output can’t grow, so prices " +
        "rise instead. This is an inflationary gap.",
      ask: "Which way should the rate go? Change {Δi} until the gap is closed.",
      change: "rate_change",
      to: "2",
      meets: (_, r) => Math.abs(r.result.after.output_gap) < 0.5,
      reply: (r) =>
        `Up, to ${num(r.result.money_after.interest_rate)}%. This is contractionary policy: dearer loans mean less spending, and ` +
        `the price level comes down by ${percent(-r.result.inflation)}.`,
    },
    {
      title: "No lower than zero",
      settings: { spending: "700", rate_change: "-5" },
      say:
        "In this deeper recession the bank has already cut the rate from 5% to 0%. Output is still " +
        "$25 billion short of what the country can make.",
      ask: "Try anyway: cut by 8 points instead of 5.",
      change: "rate_change",
      to: "-8",
      reply:
        "Nothing more happens. In this model the rate stops at 0%, so the bank has run out of " +
        "room. The government would have to help, by spending more or taxing less.",
    },
    {
      title: "When nobody borrows",
      settings: {},
      say: "The policy only works if people react. Here the cut of 1 point adds $50 billion.",
      ask: "Suppose everyone is too worried to borrow: set how much people react to 0.",
      change: "confidence",
      to: "0",
      reply: (r) =>
        `Output stays at $${num(r.result.after.output)} billion. Loans are cheaper, but nobody ` +
        "takes one.",
    },
  ],
};

export const commons: Plan<"economy.foundations.commons"> = {
  offer: "See why a shared sea runs out of fish, and what helps, in 4 short steps.",
  steps: [
    {
      title: "Everyone may fish",
      settings: {},
      say:
        "Nobody owns this sea. Boats keep coming until one more would earn nothing. That is at 24 " +
        "boats, and 400 t of the 1000 t of fish are left.",
      ask: "Suppose fish gets dearer: set its price to $4000. Do more fish survive, or fewer?",
      change: "price",
      to: "4000",
      reply: (r) =>
        `Fewer: ${num(r.result.settled.fish)} t. A better price brings ` +
        `${num(r.result.settled.boats)} boats. So few fish are left that together they catch ` +
        `${num(r.result.settled.catch)} t a year instead of 96 t.`,
    },
    {
      title: "Taking from the others",
      settings: {},
      say:
        "Each new boat leaves fewer fish for the rest, but doesn’t pay for that. With 24 boats, " +
        "fishing earns just what it costs. This is the tragedy of the commons.",
      ask: "Choose “Only boats with a licence”. There are 12 licences.",
      change: "policy",
      to: "limit",
      reply: (r) =>
        `Now ${num(r.result.settled.fish)} t of fish are left, and fishing earns ` +
        `${money(r.result.settled.surplus)} a year more than it costs. Half the boats catch almost ` +
        "as much.",
    },
    {
      title: "Too few boats",
      settings: { policy: "limit" },
      say: "With 12 boats, fishing earns $72,000 a year more than it costs.",
      ask: "Would even fewer be better? Allow only 5 boats.",
      change: "licences",
      to: "5",
      reply: (r) =>
        `More fish are left, ${num(r.result.settled.fish)} t, but fishing earns only ` +
        `${money(r.result.settled.surplus)} more than it costs. A sea that is hardly fished feeds ` +
        "fewer people.",
    },
    {
      title: "A tax instead",
      settings: { policy: "tax", tax: "0" },
      say:
        "A tax can do the same. If every boat has to pay it, fewer are worth sending out. The tax " +
        "is still 0, so there are 24 boats.",
      ask: "Raise the tax until about 12 boats are left.",
      change: "tax",
      to: "6000",
      meets: (_, r) => Math.abs(r.result.settled.boats - 12) < 1.05,
      reply: (r) =>
        `At ${money(r.parameters.tax!)} a boat there are ${num(r.result.settled.boats)} boats and ` +
        `${num(r.result.settled.fish)} t of fish, much like with 12 licences. This time the ` +
        "government gets the money.",
    },
  ],
};

export const phillips: Plan<"economy.foundations.phillips"> = {
  offer: "See whether a country can buy jobs with inflation, in 4 short steps.",
  steps: [
    {
      title: "Jobs for inflation",
      settings: { unemployment_wanted: "5" },
      say:
        "Here 5% of workers have no job. That is the natural rate: some are between jobs " +
        "(frictional), out of season, or lack the skills firms want (structural). Prices rise by the 2% a year that everyone expects.",
      ask: "Let more spending bring unemployment down to 3%.",
      change: "unemployment_wanted",
      to: "3",
      reply: (r) =>
        `It works, but inflation rises to ${num(r.result.short.inflation)}%. Firms compete for ` +
        "workers, so wages go up, and prices follow.",
    },
    {
      title: "It doesn’t last",
      settings: {},
      say:
        "Soon people expect the 4% and ask for higher wages to match. Unemployment goes back to " +
        "5%, but inflation stays at 4%.",
      ask: "Try harder: go for 2% unemployment.",
      change: "unemployment_wanted",
      to: "2",
      reply: (r) =>
        `Inflation reaches ${num(r.result.long.inflation)}%, and later unemployment is back at ` +
        `${num(r.result.long.unemployment)}% again. That is why the long-run curve is upright: in ` +
        "the long run there is nothing to trade.",
    },
    {
      title: "Bringing inflation down",
      settings: { expected_inflation: "8", unemployment_wanted: "5" },
      say: "Now prices rise by 8% a year, and everyone expects that to go on.",
      ask: "Let less spending push unemployment up to 7%.",
      change: "unemployment_wanted",
      to: "7",
      reply: (r) =>
        `Inflation falls to ${num(r.result.short.inflation)}%, and it costs jobs. Once people ` +
        `expect ${num(r.result.long.inflation)}%, unemployment goes back to ` +
        `${num(r.result.long.unemployment)}%.`,
    },
    {
      title: "Both get worse",
      settings: { event: "cost" },
      say:
        "Oil gets dearer. Unemployment rises to 7% and inflation to 4%, both at once. That is " +
        "stagflation. The whole short-run curve has moved up.",
      ask: "Make the shock twice as big: set the inflation added by the costs to 8.",
      change: "cost_push",
      to: "8",
      reply: (r) =>
        `Inflation jumps to ${num(r.result.short.inflation)}%. More spending would bring jobs back ` +
        "but push prices up further. Less spending would do the opposite.",
    },
  ],
};

export const fiscalPolicy: Plan<"economy.foundations.fiscal_policy"> = {
  offer: "See how a government can move a whole economy, in 5 short steps.",
  steps: [
    {
      title: "Spending more",
      settings: { government_change: "0" },
      say:
        "This country makes $935 billion a year, but could make $1000 billion at full " +
        "employment. More people than usual are out of work because too little is being bought.",
      ask: "Let the government buy more: set {ΔG} to 40.",
      change: "government_change",
      to: "40",
      reply: (r) =>
        `Demand moves right and output rises to $${num(r.result.after.output)} billion. The ` +
        `government now spends $${num(-r.result.budget_after)} billion more than it takes in.`,
    },
    {
      title: "Taxing less",
      settings: { government_change: "0" },
      say:
        "The government can also leave people more of their own money. They decide what to do with " +
        "it: some is spent at home, some is saved and some buys imports.",
      ask: "Cut taxes by the same $40 billion: set {ΔT} to −40.",
      change: "tax_change",
      to: "-40",
      reply: (r) =>
        `Total spending rises by only $${num(r.result.spending_change)} billion instead of 40. ` +
        "The rest was saved or spent abroad, so a tax cut is the weaker of the two.",
    },
    {
      title: "Round after round",
      settings: {},
      say:
        "So far each dollar was spent once. But the builder who is paid $100 spends part of it in a " +
        "shop, and the shopkeeper spends part of that. The picture shows these rounds.",
      ask: "Count every round, and watch the bars.",
      change: "rounds",
      to: "all",
      reply: (r) =>
        `The $40 billion becomes $${num(r.result.spending_change)} billion. The multiplier is ` +
        `${num(r.result.multiplier)}: half of each round leaks into saving, tax and imports.`,
    },
    {
      title: "Crowding out",
      settings: { rounds: "all" },
      say:
        "The government borrowed that money. When it borrows more, loans can get dearer for " +
        "everyone, and firms put off new machines and buildings.",
      ask: "Let firms invest $50 less for every $100 borrowed.",
      change: "crowding_out",
      to: "50",
      reply: (r) =>
        `Firms invest $${num(-r.result.investment_change)} billion less, so total spending rises by ` +
        `only $${num(r.result.spending_change)} billion. Economists disagree about how strong this is.`,
    },
    {
      title: "Cooling down",
      settings: { spending: "1100", government_change: "0", rounds: "all" },
      say:
        "Now people want to buy $100 billion more than the country can make. Output can’t grow, so " +
        "prices rise: an inflationary gap.",
      ask: "Which way should {ΔG} go? Change it until the gap is closed.",
      change: "government_change",
      to: "-50",
      meets: (_, r) => Math.abs(r.result.after.output_gap) < 0.5,
      reply: (r) =>
        `Down, by $50 billion: the multiplier of ${num(r.result.multiplier)} does the rest. Prices fall ` +
        `by ${percent(-r.result.inflation)}, and the deficit has become a surplus.`,
    },
  ],
};

export const marketPower: Plan<"economy.foundations.market_power"> = {
  offer: "See how a monopoly picks its price, and who pays for it, in 4 short steps.",
  steps: [
    {
      title: "Not as high as possible",
      settings: {},
      say:
        "This firm has no rivals. A high price loses buyers and a low one earns little on each. Watch " +
        "it try every output: 50 units at $14 leave the most, a profit of $200 a day.",
      ask: "Raise its fixed costs, say the rent: set {F} to 300. Does the price go up?",
      change: "fixed_cost",
      to: "300",
      reply: (r) =>
        `No. It still charges ${money(r.result.price)}, and its profit drops to ` +
        `${money(r.result.profit)}. The rent is the same at every output, so the best one doesn’t move.`,
    },
    {
      title: "Who loses?",
      settings: {},
      say:
        "The 50th unit costs $8 to make, but it sells for $14. Up to 80 units, buyers would pay " +
        "more than a unit costs. The monopoly doesn’t make them: that is the red triangle, $90 a day.",
      ask: "Let the government set a highest price.",
      change: "rule",
      to: "cap",
      reply: (r) =>
        `At $11 at most, the monopoly sells ${num(r.result.quantity)} units. It can’t keep them scarce ` +
        `to raise the price any more, and the welfare loss falls to ${money(r.result.welfare_loss)}.`,
    },
    {
      title: "Rivals arrive",
      settings: { market: "monopolistic" },
      say:
        "Think of cafés: many firms, each a little different. In the short run one of them can do as " +
        "well as a monopoly. But others see the profit, and anyone can open a café.",
      ask: "Give them time: choose the long run.",
      change: "horizon",
      to: "long",
      reply: (r) =>
        `New cafés took buyers away until the profit was gone. This one now sells ` +
        `${num(r.result.quantity)} a day at ${money(r.result.price)}, which only just covers its costs.`,
    },
    {
      title: "One in a crowd",
      settings: { market: "perfect" },
      say:
        "Now a thousand farms sell the same wheat. If one asks more than the market price, nobody " +
        "buys from it. So the price is a flat line, and the farm only picks how much to grow.",
      ask: "Let the market price fall: set {P} to 9.",
      change: "market_price",
      to: "9",
      reply: (r) =>
        `It loses ${money(-r.result.profit)} a day. Stopping would be worse, because it would still ` +
        "owe its $200 of fixed costs. In the long run some farms give up, and the price recovers.",
    },
  ],
};
