import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

afterEach(() => {
  cleanup();
  // A page brings its last run back from here after a reload; each test starts on a new visit.
  sessionStorage.clear();
});

// A page opens on a stored run (lib/starting). Component tests set up their own runs, so they
// start from the empty page; useStartingRun.test.tsx puts the real files back.
vi.mock("@/lib/starting/starting", async (real) => ({
  ...(await real<typeof import("@/lib/starting/starting")>()),
  startingRun: () => Promise.resolve(null),
  startingSample: () => Promise.resolve(null),
}));
