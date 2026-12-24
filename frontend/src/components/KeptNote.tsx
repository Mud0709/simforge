import { forgetKept } from "@/lib/runs/keptRun";
import { type OpenedResult, resultNote } from "@/lib/runs/openedRun";

const BACK = "The page was reloaded, so your last saved run and its settings are back.";

function said(result: OpenedResult | undefined, lost: boolean) {
  if (lost) return "Your last saved run could not be opened again.";
  if (result?.status === "working")
    return `The page was reloaded. The settings of your last saved run are back. ${resultNote(result)}`;
  // An identical result needs no words; one that differs does.
  if (result?.status === "shown" && result.identical === true) return BACK;
  return result?.status === "shown" ? `${BACK} ${resultNote(result)}` : resultNote(result);
}

/** Said when a reload brought the last run back, with the way to the page's defaults. */
export function KeptNote({
  result,
  lost,
}: {
  result: OpenedResult | undefined;
  /** Its record could not be read. */
  lost: boolean;
}) {
  return (
    <>
      {said(result, lost)}{" "}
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
