import type { ModelResponse } from "./client";
import { isModelResponse } from "./models";

// Roadmap 4.4, slice 3: the response union knows the integrator comparison by its model id.
const as = (id: string) => ({ model: { id } }) as unknown as ModelResponse;

describe("isModelResponse: the orbit integrator comparison", () => {
  it("recognises physics.orbits.integrators and only that id", () => {
    expect(isModelResponse(as("physics.orbits.integrators"), "physics.orbits.integrators")).toBe(
      true,
    );
    expect(isModelResponse(as("physics.orbits.two_body"), "physics.orbits.integrators")).toBe(
      false,
    );
    expect(isModelResponse(as("physics.orbits.integrators"), "physics.orbits.two_body")).toBe(
      false,
    );
  });
});
