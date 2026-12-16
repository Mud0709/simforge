import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { StrobeLab } from "./StrobeLab";

function mockFetch(positionError: number) {
  const fetchMock = vi.fn().mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify({ comparison: { max_position_error: positionError } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("StrobeLab", () => {
  it("throws once on load and checks that throw on the server, unsaved, from the hand", async () => {
    const fetchMock = mockFetch(4.5e-11);
    render(<StrobeLab onOpenInLab={() => {}} />);
    await screen.findByText("within 4.5e-11 m");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    expect(body.save_experiment).toBe(false);
    // 13 m/s at 50°, released 1.45 + 0.62 sin 50° = 1.92 m up
    expect(body.parameters).toMatchObject({
      initial_speed: 13,
      launch_angle_deg: 50,
      launch_height: 1.92,
      drag_coefficient: 0.08,
      mass: 0.43,
    });
  });

  it("keeps every throw in the runs table and can throw an earlier one again", async () => {
    mockFetch(1e-12);
    render(<StrobeLab onOpenInLab={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Throw" }));
    const table = within(screen.getAllByRole("table")[0]!);
    expect(table.getAllByRole("row")).toHaveLength(3); // header + two throws
    await userEvent.click(table.getByRole("button", { name: "Throw 1 again" }));
    expect(table.getAllByRole("row")).toHaveLength(4);
  });

  it("hands the current throw, with its release height, to the full lab", async () => {
    mockFetch(1e-12);
    const open = vi.fn();
    render(<StrobeLab onOpenInLab={open} />);
    await userEvent.click(screen.getByRole("button", { name: "Open this throw in the full lab" }));
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({ speed: 13, angle: 50, drag: 0.08, mass: 0.43, height: 1.92 }),
    );
  });

  it("says so when the server check does not run", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    render(<StrobeLab onOpenInLab={() => {}} />);
    await waitFor(() =>
      expect(screen.getAllByText("The server check did not run.").length).toBeGreaterThan(0),
    );
  });
});
