"""Write the two real datasets bundled with the Quant Lab from the files their sources publish.

Usage: python3 scripts/make_public_samples.py co2-mm-mlo.csv brent-monthly.csv

The inputs, their sources and their licences are in
backend/src/simforge/quant/profiling/samples/README.md. Values are copied as text, never rounded.
"""

from __future__ import annotations

import csv
import sys
from pathlib import Path

SAMPLES = Path(__file__).parents[1] / "backend/src/simforge/quant/profiling/samples"
LAST_YEAR = 2025


def write(source: str, value: str, header: str, first_year: int, name: str) -> None:
    with open(source, newline="") as f:
        rows = [
            f"{r['Date'][:7]}-01,{r[value]}"
            for r in csv.DictReader(f)
            if first_year <= int(r["Date"][:4]) <= LAST_YEAR
        ]
    (SAMPLES / name).write_text("\n".join([header, *rows]) + "\n")
    print(f"{name}: {len(rows)} rows, {rows[0]} to {rows[-1]}")


if __name__ == "__main__":
    co2, brent = sys.argv[1:]
    write(co2, "Average", "month,co2_ppm", 1959, "mauna_loa_co2.csv")
    write(brent, "Price", "month,price", 1988, "brent_oil.csv")
