import type { ReactNode } from "react";

/** What a reopened run filled in (or why it could not be opened), above a section's form. */
export function ReopenedNote({
  reopened,
  testId,
}: {
  reopened: { note: ReactNode; error: string | null };
  testId: string;
}) {
  return (
    <>
      {reopened.note && (
        <p className="note" role="status" data-testid={testId}>
          {reopened.note}
        </p>
      )}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
    </>
  );
}
