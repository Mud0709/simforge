/** The words under a moving picture. What changes during playback has a line and a place of its own. */
import type { ReactNode } from "react";

/** A changing reading in a space as wide as its widest text, so nothing beside it moves. */
export function Reading({ widest, children }: { widest: string; children: string }) {
  return (
    <span className="steady" data-widest={widest}>
      {children}
    </span>
  );
}

/** `live` is the line of readings; the children are the sentences that stay as they are. */
export function SceneNote({
  live,
  children,
  testId = "scene-caption",
}: {
  live?: ReactNode;
  children?: ReactNode;
  testId?: string;
}) {
  return (
    <p className="stage-note" data-testid={testId}>
      {live && <span className="stage-live">{live}</span>}
      {live && children ? " " : ""}
      {children}
    </p>
  );
}
