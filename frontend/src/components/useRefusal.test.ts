import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useRefusal } from "./useRefusal";

describe("useRefusal", () => {
  it("shows a refusal only beside the settings that were refused", () => {
    const { result, rerender } = renderHook(({ key }) => useRefusal(key), {
      initialProps: { key: "a" },
    });
    // The run was sent with "a" and is answered after the form has moved on to "b".
    const [, refuse] = result.current;
    rerender({ key: "b" });
    act(() => refuse("Too steep"));
    expect(result.current[0]).toBeNull();
    rerender({ key: "a" });
    expect(result.current[0]).toBe("Too steep");
    act(() => result.current[1](null));
    expect(result.current[0]).toBeNull();
  });
});
