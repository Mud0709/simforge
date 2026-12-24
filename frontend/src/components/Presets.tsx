"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

const PresetLoaded = createContext<(name: string | null) => void>(() => {});

/**
 * The name of the preset the run on screen came from, or null once a setting was edited after
 * loading it. `watch` goes round the settings: it sees the edits.
 */
export function usePresetOf<T>(run: T | null): {
  preset: string | null;
  watch: (settings: ReactNode) => ReactNode;
} {
  const [loaded, setLoaded] = useState<string | null>(null);
  const [of, setOf] = useState<{ run: T | null; preset: string | null }>({ run, preset: null });
  // React's "adjust state while rendering" pattern: no frame shows the new run with the old name.
  if (run !== of.run) setOf({ run, preset: loaded });
  const watch = (settings: ReactNode) => (
    <PresetLoaded.Provider value={setLoaded}>
      <div
        // Showing a setting in another unit doesn't change it.
        onChangeCapture={(e) => {
          if (!(e.target as Element).closest(".unit-choice")) setLoaded(null);
        }}
        // A button can edit too (add a disc, switch the case). A preset's own click comes after
        // this one and puts its name back.
        onClickCapture={(e) => {
          if ((e.target as Element).closest("button")) setLoaded(null);
        }}
      >
        {settings}
      </div>
    </PresetLoaded.Provider>
  );
  return { preset: run === of.run ? of.preset : loaded, watch };
}

/** The buttons that fill in a whole set of settings. */
export function PresetButtons({
  label = "Presets",
  presets,
}: {
  label?: string;
  presets: readonly { name: string; load: () => void }[];
}) {
  const setLoaded = useContext(PresetLoaded);
  if (presets.length === 0) return null;
  return (
    <div className="presets" role="group" aria-label={label}>
      {presets.map(({ name, load }) => (
        <button
          key={name}
          type="button"
          onClick={() => {
            load();
            setLoaded(name);
          }}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
