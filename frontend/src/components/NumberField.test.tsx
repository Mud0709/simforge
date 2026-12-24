import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { type NumericFieldSpec, validateField } from "@/lib/fields";
import * as gas from "@/lib/kinetic/gas_fields";
import * as integrators from "@/lib/orbits/integratorFields";
import * as orbits from "@/lib/orbits/fields";
import { toSi } from "@/lib/units";
import { NumberField } from "./NumberField";

const fields = [gas, integrators, orbits, gas.SPECIES_FIELDS]
  .flatMap((m) => Object.values(m).flat() as unknown[])
  .filter(
    (f): f is NumericFieldSpec =>
      typeof f === "object" && f !== null && "units" in f && Boolean(f.units),
  );

describe("NumberField with units", () => {
  it("prints limits that are accepted when typed back in", () => {
    const seen = new Set<string>();
    for (const field of fields)
      for (const far of ["-1e300", "1e300", "1e-300"]) {
        const error = validateField(field, far);
        if (!error) continue;
        const { unmount } = render(
          <NumberField field={field} value={far} error={error} onChange={() => {}} />,
        );
        const [, sign, limit, label] = /^Must be ([≥≤<>]) (\S+) (.+)$/.exec(
          screen.getByText(/^Must be/).textContent!,
        )!;
        unmount();
        // A limit that is not allowed itself ("> 0") has nothing to type back.
        if (sign === "<" || sign === ">") continue;
        const unit = field.units!.find((u) => u.label === label)!;
        const typed = limit!.replace("−", "-");
        expect(
          validateField(field, toSi(typed, unit)),
          `${field.name} ${typed} ${label}`,
        ).toBeNull();
        seen.add(field.name);
      }
    expect(seen.size).toBeGreaterThan(5);
  });

  it("tells a screen reader the unit as well as the number", () => {
    const field = fields.find((f) => f.name === "m1")!;
    render(<NumberField field={field} value="1.98841e30" error={null} onChange={() => {}} />);
    expect(screen.getByLabelText(field.label)).toHaveAccessibleDescription(/^Sun masses/);
  });
});
