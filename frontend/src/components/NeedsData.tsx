"use client";

import Link from "next/link";
import { useState } from "react";

import { type SampleId, profileDataset } from "@/lib/api/client";
import { requestError, useQuantData } from "@/lib/quant/dataset";

/**
 * What a data page shows before there is any data: one button that loads a sample suited to
 * the page, and the way to your own file. The sample is read once and nothing is saved.
 */
export function NeedsData({
  sample,
  title,
  onUse,
  waiting = false,
  testId,
}: {
  sample: SampleId;
  /** The sample's name on the dataset page. */
  title: string;
  /** Fills in the page's column names for this sample. */
  onUse?: () => void;
  /** The page may still open a sample by itself: say so rather than ask for data. */
  waiting?: boolean;
  testId: string;
}) {
  const { setDataset } = useQuantData();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadSample() {
    setLoading(true);
    setError(null);
    try {
      const source = { kind: "sample", sample_id: sample } as const;
      const profile = await profileDataset({ source, options: {}, save_experiment: false });
      onUse?.();
      setDataset({
        label: `sample: ${sample.replaceAll("_", " ")}`,
        sha256: profile.dataset.sha256,
        source,
        options: {},
        columns: profile.columns.map((c) => c.name),
      });
    } catch (err) {
      setError(requestError(err));
      setLoading(false);
    }
  }

  if (waiting) return <p className="bench-empty">Opening a sample…</p>;

  return (
    <div className="needs-data" data-testid={testId}>
      <h2>This page needs some data</h2>
      <p>
        {title} is a sample that suits it. You can also pick another sample or your own CSV file on
        the Datasets page, then come back here.
      </p>
      <p className="needs-data-actions">
        <button type="button" disabled={loading} onClick={() => void loadSample()}>
          {loading ? "Loading…" : "Use the sample"}
        </button>
        <Link href="/quant/datasets">Choose my own data</Link>
      </p>
      {error && (
        <p className="api-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
