import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

/** Shown for an address that has no page: where a visitor most likely wanted to go. */
export default function NotFound() {
  return (
    <>
      <header className="page-header">
        <h1>There is no page at this address</h1>
        <p>Check the address for a typo, or start from one of these.</p>
      </header>
      <section className="card">
        <ul className="questions">
          <li>
            <Link href="/physics">Physics simulations</Link>
          </li>
          <li>
            <Link href="/economy">Economics simulations</Link>
          </li>
          <li>
            <Link href="/quant">Quant simulations</Link>
          </li>
          <li>
            <Link href="/foundations">IB Foundations</Link>
          </li>
          <li>
            <Link href="/experiments">Your saved runs</Link>
          </li>
        </ul>
      </section>
    </>
  );
}
