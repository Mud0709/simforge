"use client";

import { type ReactNode, useContext } from "react";

import { Letter } from "./Letters";
import { Asked } from "./asked";

/** A setting that is a choice or typed text: its label and control, then what it is in plain words. */
export function Setting({
  name,
  plain,
  letter,
  children,
}: {
  /** What a lesson calls it. */
  name: string;
  plain?: string;
  /** The quantity's own letter, drawn large beside it. */
  letter?: string;
  children: ReactNode;
}) {
  const asked = useContext(Asked) === name;
  return (
    <div
      className={`field${plain ? " explained" : ""}${letter ? " lettered" : ""}${asked ? " asked" : ""}`}
    >
      {letter && <Letter big>{letter}</Letter>}
      {children}
      {plain && <p className="plain">{plain}</p>}
    </div>
  );
}
