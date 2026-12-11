import type { ReactNode } from "react";

import { QuantDataProvider } from "@/lib/quant/dataset";

export default function QuantLayout({ children }: { children: ReactNode }) {
  return <QuantDataProvider>{children}</QuantDataProvider>;
}
