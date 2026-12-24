import { forgetKept } from "@/lib/runs/keptRun";

/** Said when a reload brought the last run back, with the way to the page's defaults. */
export function KeptNote({ problem }: { problem: string | null }) {
  return (
    <>
      {problem ?? "The page was reloaded, so your last run and its settings are back."}{" "}
      <button
        type="button"
        className="link"
        onClick={() => {
          forgetKept();
          window.location.assign(window.location.pathname);
        }}
      >
        Start from the defaults
      </button>
    </>
  );
}
