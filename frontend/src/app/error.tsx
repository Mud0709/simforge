"use client";

/**
 * The app's error boundary (Next.js `error.tsx`): an unexpected error while drawing a page
 * shows this card inside the site layout instead of a blank page. "Try again" uses `retry()`,
 * which fetches and draws the page again (stable since Next.js 16.3; `reset()` would only
 * re-render the same children).
 */
export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <div className="card" role="alert">
      <h2>Something went wrong on this page</h2>
      <p className="note">
        SimForge could not show this page. Try again, or go back and change the inputs. A run saved
        to the experiment log before the error stays there.
      </p>
      <button type="button" onClick={retry}>
        Try again
      </button>
    </div>
  );
}
