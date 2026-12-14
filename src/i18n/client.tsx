"use client";

import { createContext, useContext } from "react";
import type { Dict } from "./dict";
import { en } from "./en";

const LocaleDictContext = createContext<Dict | null>(null);

/** Server layouts provide the request dictionary; client trees read it here. */
export function LocaleProvider({
  value,
  children,
}: {
  value: Dict;
  children: React.ReactNode;
}) {
  return <LocaleDictContext.Provider value={value}>{children}</LocaleDictContext.Provider>;
}

export function useDict(): Dict {
  const dict = useContext(LocaleDictContext);
  if (dict) return dict;
  if (process.env.NODE_ENV === "development") {
    throw new Error("useDict() must be used inside <LocaleProvider>");
  }
  return en;
}
