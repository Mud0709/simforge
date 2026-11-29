/**
 * Roadmap 3.2, slice 4: the shared shock list editor (docs/plans/ROADMAP_3_2_PLAN.md, D11).
 * The editor is extracted from `MultiplierLab`, so these cases also pin what the extraction must
 * keep (the multiplier's own tests, left unchanged, guard the page; these guard the parts).
 *
 * Interface the builder must implement (everything the plan leaves open is fixed here):
 *
 * - `components/ShockListEditor.tsx` exports `ShockListEditor` and the type `ShockValues`
 *   (`{ kind, size, start_period, persistence }`, every number kept as the text typed).
 *   It is a CONTROLLED component with these props:
 *     `shocks: ShockValues[]`                      the shocks shown, in order;
 *     `onChange(next: ShockValues[]): void`        called with the whole new list on every edit,
 *                                                  add and remove (the parent owns the state);
 *     `kinds: readonly (readonly [id, label])[]`   the `<option>`s: value = id, text = label;
 *     `fields: readonly NumericFieldSpec[]`        the three profile fields, named `size`,
 *                                                  `start_period`, `persistence` (as `spec()`
 *                                                  returns them), carrying the model's bounds
 *                                                  (min, max, integer): AD-AS size within
 *                                                  +-100, the multiplier's within +-1e4;
 *     `defaultShock: ShockValues`                  what "Add shock" appends;
 *     `maxShocks: number`                          "Add shock" is disabled at this count, where
 *                                                  the text "At most <N> shocks" is shown;
 *     `showErrors: boolean`                        an invalid field is marked
 *                                                  `aria-invalid="true"` only when true (the page
 *                                                  sets it after Run is pressed); when false
 *                                                  every field is `aria-invalid="false"`.
 * - Markup exactly as `MultiplierLab` has it today: an outer `<fieldset>` with legend "Shocks";
 *   one inner `<fieldset>` per shock with legend "Shock 1", "Shock 2", ... (role "group");
 *   in it a `<select>` labelled "Kind" and `NumberField`s labelled "Size", "Start period",
 *   "Persistence ρ" (label text = the spec's label, then its unit); a button "Remove shock N"
 *   per shock; below, a button "Add shock".
 * - The editor holds no state of its own and knows no model: the cost-push cap (rho <= 0.9), the
 *   cross-field rules and the horizon belong to the server (its 422 text is shown by the page).
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { vi } from "vitest";

import type { NumericFieldSpec } from "@/lib/fields";
import { ShockListEditor, type ShockValues } from "./ShockListEditor";

const field = (f: Partial<NumericFieldSpec> & Pick<NumericFieldSpec, "name" | "label">) =>
  ({ unit: "", description: "", default: 0, ...f }) as NumericFieldSpec;

// The AD-AS props (plan D3, D11): four kinds, |size| <= 100 log points, default monetary +5 at 5.
const AD_AS_KINDS = [
  ["demand", "Demand"],
  ["fiscal", "Fiscal"],
  ["monetary", "Monetary"],
  ["cost_push", "Cost-push"],
] as const;
const AD_AS_FIELDS = [
  field({ name: "size", label: "Size", unit: "log points", min: -100, max: 100 }),
  field({ name: "start_period", label: "Start period", unit: "period", min: 1, integer: true }),
  field({ name: "persistence", label: "Persistence ρ", unit: "share", min: 0, max: 1 }),
];
const AD_AS_DEFAULT: ShockValues = {
  kind: "monetary",
  size: "5",
  start_period: "5",
  persistence: "1",
};

// The multiplier's props (3.1 D4): three kinds, |size| <= 1e4, default government spending +10.
const MULT_KINDS = [
  ["government_spending", "Government spending"],
  ["lump_sum_tax", "Lump-sum tax"],
  ["private_demand", "Private demand"],
] as const;
const MULT_FIELDS = [
  field({ name: "size", label: "Size", unit: "per period", min: -1e4, max: 1e4 }),
  AD_AS_FIELDS[1]!,
  AD_AS_FIELDS[2]!,
];
const MULT_DEFAULT: ShockValues = {
  kind: "government_spending",
  size: "10",
  start_period: "5",
  persistence: "1",
};

type Props = {
  kinds: typeof AD_AS_KINDS | typeof MULT_KINDS;
  fields: NumericFieldSpec[];
  defaultShock: ShockValues;
  maxShocks: number;
};
const AD_AS: Props = {
  kinds: AD_AS_KINDS,
  fields: AD_AS_FIELDS,
  defaultShock: AD_AS_DEFAULT,
  maxShocks: 4,
};
const MULT: Props = {
  kinds: MULT_KINDS,
  fields: MULT_FIELDS,
  defaultShock: MULT_DEFAULT,
  maxShocks: 4,
};

/** A parent that owns the state, as a page does; `spy` sees every list the editor reports. */
function Harness({
  props,
  initial,
  showErrors = true,
  spy,
}: {
  props: Props;
  initial?: ShockValues[];
  showErrors?: boolean;
  spy?: (next: ShockValues[]) => void;
}) {
  const [shocks, setShocks] = useState<ShockValues[]>(initial ?? [props.defaultShock]);
  return (
    <ShockListEditor
      {...props}
      shocks={shocks}
      showErrors={showErrors}
      onChange={(next) => {
        spy?.(next);
        setShocks(next);
      }}
    />
  );
}

const group = (n: number) => screen.getByRole("group", { name: `Shock ${n}` });
const groups = () => screen.getAllByRole("group", { name: /^Shock \d+$/ });
async function set(label: RegExp, value: string, n = 1) {
  const input = within(group(n)).getByLabelText(label);
  await userEvent.clear(input);
  await userEvent.type(input, value);
}

describe("ShockListEditor: what it shows", () => {
  it("is a fieldset 'Shocks' with one numbered group per shock", () => {
    render(<Harness props={AD_AS} initial={[AD_AS_DEFAULT, MULT_DEFAULT]} />);
    expect(screen.getByRole("group", { name: "Shocks" })).toBeInTheDocument();
    expect(groups()).toHaveLength(2);
    expect(group(2)).toBeInTheDocument();
  });

  it("offers exactly the kinds it is given: the four AD-AS kinds, with their API ids", () => {
    render(<Harness props={AD_AS} />);
    const options = within(within(group(1)).getByLabelText("Kind")).getAllByRole("option");
    expect(options.map((o) => (o as HTMLOptionElement).value)).toEqual([
      "demand",
      "fiscal",
      "monetary",
      "cost_push",
    ]);
    expect(options.map((o) => o.textContent)).toEqual([
      "Demand",
      "Fiscal",
      "Monetary",
      "Cost-push",
    ]);
  });

  it("offers the multiplier's three kinds when given those instead", () => {
    render(<Harness props={MULT} />);
    const options = within(within(group(1)).getByLabelText("Kind")).getAllByRole("option");
    expect(options.map((o) => (o as HTMLOptionElement).value)).toEqual([
      "government_spending",
      "lump_sum_tax",
      "private_demand",
    ]);
  });

  it("shows each shock's kind and the text typed in its three fields", () => {
    render(
      <Harness
        props={AD_AS}
        initial={[{ kind: "cost_push", size: "-2.5", start_period: "7", persistence: "0.5" }]}
      />,
    );
    const g = within(group(1));
    expect(g.getByLabelText("Kind")).toHaveValue("cost_push");
    expect(g.getByLabelText(/^Size/)).toHaveValue("-2.5");
    expect(g.getByLabelText(/^Start period/)).toHaveValue("7");
    expect(g.getByLabelText(/^Persistence/)).toHaveValue("0.5");
    // The unit of the spec follows the label, as NumberField writes it.
    expect(g.getByLabelText(/^Size/)).toBe(g.getByLabelText("Size (log points)"));
  });
});

describe("ShockListEditor: adding and removing", () => {
  it.each([
    ["AD-AS", AD_AS, AD_AS_DEFAULT],
    ["multiplier", MULT, MULT_DEFAULT],
  ])("appends the %s default shock with Add shock", async (_n, props, expected) => {
    const spy = vi.fn();
    render(<Harness props={props} spy={spy} />);
    await userEvent.click(screen.getByRole("button", { name: "Add shock" }));
    expect(spy).toHaveBeenLastCalledWith([props.defaultShock, expected]);
    expect(groups()).toHaveLength(2);
    expect(within(group(2)).getByLabelText("Kind")).toHaveValue(expected.kind);
    expect(within(group(2)).getByLabelText(/^Size/)).toHaveValue(expected.size);
  });

  it("refuses a fifth shock: disabled at four, with the text, and a click changes nothing", async () => {
    const spy = vi.fn();
    render(<Harness props={AD_AS} spy={spy} />);
    const add = screen.getByRole("button", { name: "Add shock" });
    expect(screen.queryByText(/at most 4 shocks/i)).not.toBeInTheDocument();
    for (let n = 2; n <= 4; n++) await userEvent.click(add);
    expect(groups()).toHaveLength(4);
    expect(add).toBeDisabled();
    expect(screen.getByText(/at most 4 shocks/i)).toBeInTheDocument();
    const calls = spy.mock.calls.length;
    await userEvent.click(add);
    expect(groups()).toHaveLength(4);
    expect(spy.mock.calls.length).toBe(calls);
  });

  it("takes the maximum count from its prop, not from a constant", async () => {
    render(<Harness props={{ ...AD_AS, maxShocks: 2 }} />);
    const add = screen.getByRole("button", { name: "Add shock" });
    await userEvent.click(add);
    expect(add).toBeDisabled();
    expect(screen.getByText(/at most 2 shocks/i)).toBeInTheDocument();
  });

  it("removes a shock, renumbers the rest, and allows adding again", async () => {
    const spy = vi.fn();
    render(<Harness props={{ ...AD_AS, maxShocks: 3 }} spy={spy} />);
    const add = screen.getByRole("button", { name: "Add shock" });
    await userEvent.click(add);
    await userEvent.click(add);
    expect(add).toBeDisabled();
    await set(/^Size/, "7", 2);
    await set(/^Size/, "8", 3);
    await userEvent.click(screen.getByRole("button", { name: "Remove shock 2" }));
    expect(groups()).toHaveLength(2);
    expect(within(group(2)).getByLabelText(/^Size/)).toHaveValue("8");
    expect(spy.mock.lastCall![0]).toHaveLength(2);
    expect(add).toBeEnabled();
  });
});

describe("ShockListEditor: editing reports the whole list", () => {
  it("reports a changed kind and changed numbers, as typed, in order", async () => {
    const spy = vi.fn();
    render(<Harness props={AD_AS} spy={spy} />);
    await userEvent.selectOptions(within(group(1)).getByLabelText("Kind"), "cost_push");
    await set(/^Size/, "-3.5");
    await set(/^Start period/, "7");
    await set(/^Persistence/, "0.5");
    expect(spy.mock.lastCall![0]).toEqual([
      { kind: "cost_push", size: "-3.5", start_period: "7", persistence: "0.5" },
    ]);
  });

  it("changes only the shock edited", async () => {
    const spy = vi.fn();
    render(<Harness props={AD_AS} initial={[AD_AS_DEFAULT, AD_AS_DEFAULT]} spy={spy} />);
    await set(/^Size/, "9", 2);
    expect(spy.mock.lastCall![0]).toEqual([AD_AS_DEFAULT, { ...AD_AS_DEFAULT, size: "9" }]);
  });
});

describe("ShockListEditor: bounded fields (the bounds are props)", () => {
  const invalid = (n = 1, label: RegExp = /^Size/) =>
    within(group(n)).getByLabelText(label).getAttribute("aria-invalid");

  it("AD-AS props refuse a size of 101 and -101 but accept 100 and -100", async () => {
    render(<Harness props={AD_AS} />);
    await set(/^Size/, "101");
    expect(invalid()).toBe("true");
    await set(/^Size/, "-101");
    expect(invalid()).toBe("true");
    await set(/^Size/, "100");
    expect(invalid()).toBe("false");
    await set(/^Size/, "-100");
    expect(invalid()).toBe("false");
  });

  it("the same editor with the multiplier's props still accepts a size of 1e4, and refuses 10001", async () => {
    render(<Harness props={MULT} />);
    await set(/^Size/, "10000");
    expect(invalid()).toBe("false");
    await set(/^Size/, "-10000");
    expect(invalid()).toBe("false");
    await set(/^Size/, "101"); // fine for the multiplier, refused for AD-AS above
    expect(invalid()).toBe("false");
    await set(/^Size/, "10001");
    expect(invalid()).toBe("true");
  });

  it("AD-AS props refuse the multiplier's 1e4 (the bound is the prop's, not a constant)", async () => {
    render(<Harness props={AD_AS} />);
    await set(/^Size/, "10000");
    expect(invalid()).toBe("true");
  });

  it.each([
    ["persistence above 1", /^Persistence/, "1.5"],
    ["persistence below 0", /^Persistence/, "-0.1"],
    ["a start period of 0", /^Start period/, "0"],
    ["a fractional start period", /^Start period/, "2.5"],
    ["a non-numeric size", /^Size/, "abc"],
    ["an empty size", /^Size/, ""],
  ])("marks %s invalid", async (_n, label, value) => {
    render(<Harness props={AD_AS} />);
    const input = within(group(1)).getByLabelText(label);
    await userEvent.clear(input);
    if (value) await userEvent.type(input, value);
    expect(input).toHaveAttribute("aria-invalid", "true");
  });

  it("marks the field of the shock that is wrong, not its neighbours", async () => {
    render(<Harness props={AD_AS} initial={[AD_AS_DEFAULT, { ...AD_AS_DEFAULT, size: "101" }]} />);
    expect(invalid(1)).toBe("false");
    expect(invalid(2)).toBe("true");
    expect(invalid(2, /^Start period/)).toBe("false");
  });

  it("marks nothing until errors are to be shown", () => {
    render(
      <Harness props={AD_AS} initial={[{ ...AD_AS_DEFAULT, size: "101" }]} showErrors={false} />,
    );
    expect(invalid()).toBe("false");
  });
});
