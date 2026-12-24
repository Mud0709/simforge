import Link from "next/link";

import { HomeLauncher } from "@/components/HomeLauncher";
import { LabFigure } from "@/components/LabFigure";
import { CarriedFigure, OPEN_LAB, PageTransition } from "@/components/PageTransition";
import { QuestionList } from "@/components/QuestionList";
import { ECONOMICS, MATHS, PHYSICS } from "@/lib/nav/foundations";
import { FEATURED, LAB_ABOUT, MENUS, pagesOf } from "@/lib/nav/menus";

const IB = [
  { name: "Physics", href: "/foundations/physics", count: PHYSICS.length },
  { name: "Economics", href: "/foundations/economy", count: ECONOMICS.length },
  { name: "Maths", href: "/foundations/quant", count: MATHS.length },
];

const LABS = [
  { menu: "Physics", id: "physics", href: "/physics" },
  { menu: "Economics", id: "economics", href: "/economy" },
  { menu: "Quant", id: "quant", href: "/quant" },
] as const;

export default function Home() {
  return (
    <PageTransition>
      <HomeLauncher>
        <h1>Simulations for physics, economics and data</h1>
        <p>
          Every page asks a question. Change a setting and run it, and the page tells you what
          happened and why. <Link href="/guide">How to use SimForge</Link>
        </p>
      </HomeLauncher>

      <div className="home-body">
        <p className="home-model">
          There&apos;s no air in this one, so its path comes from an exact formula. The{" "}
          <Link href="/physics/projectile">projectile page</Link> adds air, height and gravity.
        </p>

        <h2 className="home-heading">Pick a question</h2>
        <div className="home-labs">
          {LABS.map((lab) => {
            const pages = pagesOf(MENUS.find((m) => m.label === lab.menu)!);
            return (
              <section key={lab.id} className="card" aria-labelledby={`home-${lab.id}`}>
                <CarriedFigure lab={lab.menu}>
                  <LabFigure of={lab.menu} />
                </CarriedFigure>
                <h3 id={`home-${lab.id}`}>{lab.menu}</h3>
                <p>{LAB_ABOUT[lab.menu]}</p>
                <QuestionList links={pages.filter((l) => FEATURED.includes(l.href))} />
                <p className="home-more">
                  <Link href={lab.href} transitionTypes={[OPEN_LAB]}>
                    All {pages.length} {lab.menu.toLowerCase()} pages
                  </Link>
                </p>
              </section>
            );
          })}
        </div>

        <section className="card home-ib" aria-labelledby="home-ib">
          <div>
            <h2 id="home-ib">Studying the IB?</h2>
            <p>
              These are shorter simulations that follow the IB guide. Each one says which topic it
              covers and which parts are HL.
            </p>
          </div>
          <ul>
            {IB.map((s) => (
              <li key={s.name}>
                <Link href={s.href}>IB {s.name}</Link>
                <span>
                  {s.count} {s.count === 1 ? "simulation" : "simulations"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </PageTransition>
  );
}
