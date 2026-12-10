"use client";

/**
 * The app's error boundary (Next.js `error.tsx`): an unexpected error while drawing a page
 * shows this card inside the site layout instead of a blank page. Inputs typed on the page are
 * lost on "Try again" only if the page itself cannot be drawn again.
 */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card" role="alert">
      <h1>Something went wrong on this page</h1>
      <p className="note">
        SimForge could not show this page. Nothing was saved by the failed step. Try again, or go
        back and change the inputs.
      </p>
      <button type="button" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
