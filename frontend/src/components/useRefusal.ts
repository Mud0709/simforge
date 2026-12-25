import { useCallback, useState } from "react";

/**
 * Why the last run failed. A refusal is about the settings that were sent, so it shows only while
 * those are the settings on the page: `key` is the form as text.
 */
export function useRefusal(key: string): [string | null, (message: string | null) => void] {
  const [refusal, setRefusal] = useState<{ key: string; message: string } | null>(null);
  // Called at the end of a run, this is still the function of the settings that were sent.
  const refuse = useCallback(
    (message: string | null) => setRefusal(message === null ? null : { key, message }),
    [key],
  );
  return [refusal?.key === key ? refusal.message : null, refuse];
}
