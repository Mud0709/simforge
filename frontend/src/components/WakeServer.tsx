"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { wakeServer } from "@/lib/api/waking";

/**
 * Has the server ready before Run is pressed: when a page with models opens, and again when
 * someone changes a setting after a long read. It draws nothing.
 */
export function WakeServer() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname) return;
    const wake = () => wakeServer(pathname);
    wake();
    document.addEventListener("input", wake);
    return () => document.removeEventListener("input", wake);
  }, [pathname]);
  return null;
}
