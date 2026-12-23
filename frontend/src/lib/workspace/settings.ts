/**
 * What the settings of the `Bench` pages are called in a sentence, so that a rerun can say
 * "You changed the cost from 10 bps to 25 bps". A stored setting is matched by the last part of
 * its name in the run record.
 */
import type { ModelResponse } from "@/lib/api/client";
import type { ModelId } from "@/lib/api/models";
import { NK3_FIELDS } from "@/lib/economy/nk3Fields";
import { formatSig } from "@/lib/format";
import { RESONANCE_SWEEP_FIELDS } from "@/lib/oscillator/fields";
import { PARAMETER_FIELDS } from "@/lib/projectile/fields";
import { QUADRATIC_PARAMETER_FIELDS } from "@/lib/projectile/quadraticFields";
import type { ChangeField } from "./readings";

const setting = (
  name: string,
  label: string,
  unit = "",
  say?: ChangeField["say"],
): ChangeField => ({ name, label, unit, say });

const words =
  (names: Record<string, string>): ChangeField["say"] =>
  (v) =>
    names[String(v)] ?? String(v);
const list: ChangeField["say"] = (v) => (Array.isArray(v) && v.length ? v.join(", ") : "none");
const percent: ChangeField["say"] = (v) => `${formatSig(100 * Number(v), 6)}%`;
const onOff: ChangeField["say"] = (v) => (v ? "on" : "off");
const automatic: ChangeField["say"] = (v) => (v == null ? "automatic" : String(v));

type Named = { index: number; name: string } | null | undefined;

/** The name behind a column's position, in the run it belongs to. */
const columnName: ChangeField["say"] = (v, r) => {
  if (v == null) return "none";
  const { column, time_column, response, predictors, columns, time, durbin_watson } =
    r as unknown as {
      column?: Named;
      time_column?: Named;
      response?: Named;
      predictors?: Named[];
      columns?: Named[];
      time?: { index: number; column: string } | null;
      durbin_watson?: { time_column: Named } | null;
    };
  const known: Named[] = [
    column,
    time_column,
    response,
    ...(predictors ?? []),
    ...(columns ?? []),
    time && { index: time.index, name: time.column },
    durbin_watson?.time_column,
  ];
  return known.find((c) => c?.index === v)?.name ?? `column ${Number(v) + 1}`;
};
const columnNames: ChangeField["say"] = (v, r) =>
  (v as number[]).map((i) => columnName(i, r)).join(", ");

const SEED = setting("seed", "The seed", "", String);
const DATE = setting("time_column", "The date column", "", columnName);
const COLUMN = setting("column", "The column", "", columnName);
const CONFIDENCE = setting("confidence", "The confidence level", "", percent);
const SAMPLES = setting("replications", "The number of samples", "", String);

const TRADING: ChangeField[] = [
  setting("column", "The price column", "", columnName),
  DATE,
  setting(
    "direction",
    "The direction",
    "",
    words({ long_only: "long only", long_short: "long and short" }),
  ),
  setting("cost_bps", "The cost", "bps"),
  setting("periods_per_year", "The periods per year", "", automatic),
  setting("train_share", "The training share", "", percent),
  setting("train", "The training window", "periods"),
  setting("test", "The test window", "periods"),
  setting("anchored", "Anchored training", "", onOff),
  setting("null_reps", "The number of shuffles", "", String),
  setting("bootstrap_reps", "The number of resamples", "", String),
  setting("block", "The block length", "", automatic),
  setting("lookback", "The lookback", "", (v) => (Array.isArray(v) ? v.join(", ") : `${v}`)),
  setting("fast", "The fast window", "", (v) => (Array.isArray(v) ? v.join(", ") : `${v}`)),
  setting("slow", "The slow window", "", (v) => (Array.isArray(v) ? v.join(", ") : `${v}`)),
  setting("window", "The window", "", (v) => (Array.isArray(v) ? v.join(", ") : `${v}`)),
  setting("entry", "The entry threshold", "", (v) => (Array.isArray(v) ? v.join(", ") : `${v}`)),
  SEED,
];

const NK3: ChangeField[] = [
  ...NK3_FIELDS.filter((f) => f.name !== "horizon"),
  setting("horizon", "Horizon", "periods"),
  setting("persistence", "Persistence ρ"),
  setting("sigma", "Standard deviation σ"),
  setting("n_paths", "The number of paths", "", String),
  setting("outcome", "The outcome", "", (_, r) =>
    "outcome_label" in r ? String(r.outcome_label) : "another one",
  ),
  setting("delta", "The change tried on each setting", "", percent),
  setting("lower", "The lowest value swept"),
  setting("upper", "The highest value swept"),
  setting("n_points", "The number of sweep points", "", String),
  SEED,
];

const THROW: ChangeField[] = [
  ...PARAMETER_FIELDS,
  ...QUADRATIC_PARAMETER_FIELDS,
  setting("n_angles", "The number of angles", "", String),
];

const SETTINGS: Partial<Record<ModelId, readonly ChangeField[]>> = {
  "physics.projectile.angle_sweep": THROW,
  "physics.projectile.quadratic_angle_sweep": THROW,
  "physics.oscillator.resonance_sweep": RESONANCE_SWEEP_FIELDS,
  "economy.nk3.impulse_responses": NK3,
  "economy.nk3.monte_carlo": NK3,
  "economy.nk3.schools": NK3,
  "economy.nk3.sensitivity": NK3,
  "quant.data.explore": [setting("columns", "The columns", "", columnNames), DATE],
  "quant.stats.correlation": [setting("columns", "The columns", "", columnNames), CONFIDENCE],
  "quant.stats.correlation.coverage": [
    setting("rho", "The true correlation"),
    setting("n", "The pairs per sample", "", String),
    SAMPLES,
    CONFIDENCE,
    setting(
      "scenario",
      "The data",
      "",
      words({ normal: "bell-shaped", t3: "heavy-tailed (t with 3 degrees of freedom)" }),
    ),
    SEED,
  ],
  "quant.stats.ols": [
    setting("response", "The response", "", columnName),
    setting("predictors", "The predictors", "", columnNames),
    setting("intercept", "The intercept", "", onOff),
    setting("robust", "The robust standard errors", "", list),
    CONFIDENCE,
    DATE,
  ],
  "quant.stats.ols.coverage": [
    setting("n", "The rows per sample", "", String),
    SAMPLES,
    CONFIDENCE,
    setting(
      "scenario",
      "The error spread",
      "",
      words({ unequal: "growing with x", equal: "equal everywhere" }),
    ),
    SEED,
  ],
  "quant.series.analyse": [
    COLUMN,
    DATE,
    setting(
      "transform",
      "The change made to the values",
      "",
      words({
        none: "none",
        log: "natural log",
        difference: "difference",
        simple_return: "simple return",
        log_return: "log return",
      }),
    ),
    setting("window", "The rolling window", "", automatic),
    setting("annualise", "Annualising", "", (v) => (v == null ? "off" : `${v} a year`)),
    setting("lags", "The number of lags", "", automatic),
    setting("period", "The seasonal period", "", (v) => (v == null ? "none" : `${v}`)),
    setting("stl_robust", "Robust STL", "", onOff),
    setting(
      "deterministic",
      "What the stationarity tests include",
      "",
      words({ c: "a constant", ct: "a constant and a trend" }),
    ),
  ],
  "quant.series.forecast": [
    COLUMN,
    DATE,
    setting("log", "Forecasting the log", "", onOff),
    setting("horizon", "The steps ahead", "", automatic),
    setting("period", "The seasonal period", "", (v) => (v == null ? "none" : `${v}`)),
    setting("methods", "The methods", "", (v) =>
      v == null ? "all that apply" : (v as string[]).join(", ").replaceAll("_", " "),
    ),
    setting("ar_order", "The AR order", "", automatic),
    setting("origins", "The points in the past to test", "", String),
    setting("initial", "The first training window", "", automatic),
  ],
  "quant.series.forecast.coverage": [
    setting(
      "scenario",
      "The series",
      "",
      words({ random_walk: "a random walk", ar1: "AR(1) with φ = 0.7" }),
    ),
    setting("n", "The history length", "", String),
    setting("horizon", "The steps ahead", "", String),
    setting("level", "The interval level", "", percent),
    SAMPLES,
    SEED,
  ],
  "quant.backtest.run": TRADING,
  "quant.backtest.walk_forward": TRADING,
  "quant.backtest.overfit": TRADING,
  "quant.backtest.walk_forward.coverage": [
    setting(
      "scenario",
      "The returns",
      "",
      words({
        iid_normal: "independent and normal",
        iid_t5: "independent with fat tails",
        ar1: "autocorrelated",
      }),
    ),
    setting("sharpe", "The true Sharpe ratio"),
    setting("n", "The returns per series", "", String),
    setting("bootstrap", "The bootstrap", "", onOff),
    setting("bootstrap_reps", "The number of resamples", "", String),
    SAMPLES,
    SEED,
  ],
};

export const settingsOf = (r: ModelResponse | null): readonly ChangeField[] =>
  (r && SETTINGS[r.model.id as ModelId]) ?? [];

/** Lists where one choice brings settings of its own, so the choice is what gets named. */
export const BENCH_CASES: readonly { kind: string; label: string }[] = [
  { kind: "buy_and_hold", label: "buy and hold" },
  { kind: "ma_crossover", label: "moving-average crossover" },
  { kind: "momentum", label: "momentum" },
  { kind: "mean_reversion", label: "mean reversion" },
  { kind: "holdout", label: "holdout" },
  { kind: "walk_forward", label: "walk-forward" },
];
