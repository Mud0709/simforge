"use client";

import { type ReactNode, useContext } from "react";

import { Asked } from "./asked";

/** A setting that is a choice or typed text: its label and control, then what it is in plain words. */
export function Setting({
  name,
  plain,
  children,
}: {
  /** What a lesson calls it. */
  name: string;
  plain?: string;
  children: ReactNode;
}) {
  const asked = useContext(Asked) === name;
  return (
    <div className={`field${plain ? " explained" : ""}${asked ? " asked" : ""}`}>
      {children}
      {plain && <p className="plain">{plain}</p>}
    </div>
  );
}
