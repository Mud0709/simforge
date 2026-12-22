/**
 * Test double for GraphTabs (used through vi.mock): every graph at once, each named, so a page's
 * test can check all its charts without opening them in turn. GraphTabs.test.tsx covers the tabs.
 */
import type { ReactNode } from "react";

export function Graph({ children }: { name: string; children: ReactNode }) {
  return <>{children}</>;
}

export function GraphTabs({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
