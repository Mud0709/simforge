import { createContext } from "react";

/** The setting a lesson asks to change now, by its name; a repeated one with its row before it. */
export const Asked = createContext<string | null>(null);
