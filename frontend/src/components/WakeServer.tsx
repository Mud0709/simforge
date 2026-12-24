"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { wakeServer } from "@/lib/api/waking";

const HAS_MODELS = /^\/(physics|economy|quant|foundations)(\/|$)/;

/**
 * Has the server ready before Run is pressed: when a page with models opens, and again when
 * someone changes a setting after a long read. It draws nothing.
 */
export function WakeServer() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname || !HAS_MODELS.test(pathname)) return;
    wakeServer();
    document.addEventListener("input", wakeServer);
    return () => document.removeEventListener("input", wakeServer);
  }, [pathname]);
  return null;
}
