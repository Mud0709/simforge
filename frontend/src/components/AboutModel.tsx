"use client";

import { createContext, useContext, type ReactNode } from "react";

const About = createContext<ReactNode>(null);

/** Hands a page's description to the `Workspace` inside it, which shows it in its fold. */
export function AboutProvider({ about, children }: { about: ReactNode; children: ReactNode }) {
  return <About.Provider value={about}>{children}</About.Provider>;
}

export const useAbout = () => useContext(About);
