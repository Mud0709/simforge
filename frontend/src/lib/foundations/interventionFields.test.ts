import {
  INTERVENTION_AMOUNT_FIELDS,
  interventionFields,
  toInterventionForm,
  toInterventionRequest,
} from "./interventionFields";

// The defaults come from the OpenAPI contract (backend schemas.py): a = 1000, b = 50,
// c = -200, d = 100 and a tax of 3 levied on sellers.
describe("intervention form", () => {
  it("builds the contract's default request: a tax of 3 on sellers", () => {
    expect(toInterventionRequest(toInterventionForm({}))).toEqual({
      demand_intercept: 1000,
      demand_slope: 50,
      supply_intercept: -200,
      supply_slope: 100,
      intervention: { kind: "tax", per_unit: 3, levied_on: "sellers" },
    });
  });

  it("round-trips a stored floor and a stored subsidy on buyers", () => {
    const floor = {
      demand_intercept: 742.5,
      demand_slope: 23.75,
      supply_intercept: 61.25,
      supply_slope: 18.5,
      intervention: { kind: "price_floor" as const, price: 29.5 },
    };
    expect(toInterventionRequest(toInterventionForm(floor))).toEqual(floor);
    const subsidy = {
      demand_intercept: 1000,
      demand_slope: 50,
      supply_intercept: -200,
      supply_slope: 100,
      intervention: { kind: "subsidy" as const, per_unit: 1.5, levied_on: "buyers" as const },
    };
    expect(toInterventionRequest(toInterventionForm(subsidy))).toEqual(subsidy);
  });

  it.each([
    { kind: "percentage_tax" as const, percent: 25 },
    { kind: "minimum_wage" as const, wage: 11.5 },
  ])("round-trips a stored $kind, which has no side to choose", (intervention) => {
    const request = toInterventionRequest(toInterventionForm({ intervention }));
    expect(request.intervention).toEqual(intervention);
  });

  it("keeps each kind's amount when the kind changes", () => {
    const form = toInterventionForm({});
    form.values.tax_per_unit = "4";
    form.values.ceiling_price = "7";
    expect(toInterventionRequest({ ...form, kind: "price_ceiling" }).intervention).toEqual({
      kind: "price_ceiling",
      price: 7,
    });
    expect(toInterventionRequest(form).intervention).toEqual({
      kind: "tax",
      per_unit: 4,
      levied_on: "sellers",
    });
  });

  it("checks only the curves and the chosen kind's amount", () => {
    expect(interventionFields("price_floor").map((f) => f.name)).toEqual([
      "demand_intercept",
      "demand_slope",
      "supply_intercept",
      "supply_slope",
      "floor_price",
    ]);
    expect(INTERVENTION_AMOUNT_FIELDS.tax.default).toBe(3);
    expect(INTERVENTION_AMOUNT_FIELDS.price_floor.default).toBe(10);
  });
});
