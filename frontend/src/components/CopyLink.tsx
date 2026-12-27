"use client";

import { useId, useState } from "react";

/** A button that copies a link to a page of this site. When the browser refuses, it shows it. */
export function CopyLink({ path, label }: { path: string | null; label: string }) {
  const id = useId();
  const [done, setDone] = useState<{ path: string; copied: boolean } | null>(null);
  if (!path) return null;
  const now = done?.path === path ? done : null;
  async function copy(to: string) {
    let copied = true;
    try {
      await navigator.clipboard.writeText(window.location.origin + to);
    } catch {
      copied = false; // not allowed here, or an old browser
    }
    setDone({ path: to, copied });
  }
  return (
    <div className="copy-link">
      <button type="button" className="secondary" onClick={() => void copy(path)}>
        {label}
      </button>
      <span aria-live="polite">{now?.copied ? "Link copied." : ""}</span>
      {now && !now.copied && (
        <>
          <label htmlFor={id}>Copy this link</label>
          <input
            id={id}
            readOnly
            value={window.location.origin + path}
            onFocus={(e) => e.target.select()}
          />
        </>
      )}
    </div>
  );
}
