import { useState } from "react";

/**
 * What stops a run, said beside Run: the setting itself can be a screen away. Spread `watch` on the
 * element that holds the form.
 */
export function useRefusedField() {
  const [refused, setRefused] = useState<string | null>(null);
  return {
    refused,
    watch: {
      onSubmit: (e: React.FormEvent<HTMLElement>) => {
        const page = e.currentTarget;
        // The form marks its own errors while it handles the event, so look one moment later.
        setTimeout(() => {
          const field = page.querySelector<HTMLInputElement>('[aria-invalid="true"]');
          const label = field?.labels?.[0]?.textContent?.trim();
          const why = field && document.getElementById(`${field.id}-error`)?.textContent?.trim();
          setRefused(
            field
              ? `It didn't run. Check “${label ?? "the settings"}”${why ? `: ${why}` : ""}`
              : null,
          );
        }, 0);
      },
      onChange: () => setRefused(null),
    },
  };
}
