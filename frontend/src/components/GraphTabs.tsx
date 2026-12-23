"use client";

import {
  Children,
  isValidElement,
  useId,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

interface GraphProps {
  /** The tab's short name, such as "Energy". */
  name: string;
  children: ReactNode;
}

/** One graph of a page: a tab of `GraphTabs`. */
export function Graph({ children }: GraphProps) {
  return <>{children}</>;
}

/**
 * A page's graphs, one at a time. Only the open graph is mounted, so a chart always draws at its
 * real size and a page with five graphs costs one. With a single graph there is no tab list.
 */
export function GraphTabs({ children }: { children: ReactNode }) {
  const graphs = Children.toArray(children).filter(isValidElement<GraphProps>);
  const [chosen, setChosen] = useState<string | null>(null);
  const id = useId();
  const at = Math.max(
    0,
    graphs.findIndex((g) => g.props.name === chosen),
  );
  const open = graphs[at];
  if (!open) return null;
  if (graphs.length === 1) return <div className="graph">{open}</div>;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = graphs.length;
    const to: Record<string, number> = {
      ArrowRight: (at + 1) % n,
      ArrowLeft: (at - 1 + n) % n,
      Home: 0,
      End: n - 1,
    };
    const next = to[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setChosen(graphs[next]!.props.name);
    (e.currentTarget.children[next] as HTMLElement | undefined)?.focus();
  };

  return (
    <div className="graph">
      <div className="graph-tabs" role="tablist" aria-label="Graphs" onKeyDown={onKeyDown}>
        {graphs.map((g, i) => (
          <button
            key={g.props.name}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-selected={i === at}
            aria-controls={`${id}-panel`}
            tabIndex={i === at ? 0 : -1}
            onClick={() => setChosen(g.props.name)}
          >
            {g.props.name}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${at}`}>
        {open}
      </div>
    </div>
  );
}
