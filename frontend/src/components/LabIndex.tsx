import { LabFigure } from "./LabFigure";
import { CarriedFigure, PageTransition } from "./PageTransition";
import { QuestionList } from "./QuestionList";
import { MENUS } from "@/lib/nav/menus";

/** A lab's own page: every simulator in its menu, by the question it asks. */
export function LabIndex({ menu, about }: { menu: string; about: string }) {
  return (
    <PageTransition>
      <header className="page-header index-header">
        <CarriedFigure lab={menu}>
          <LabFigure of={menu} />
        </CarriedFigure>
        <h1>{menu} simulations</h1>
        <p>{about}</p>
      </header>
      <div className="home-labs">
        {MENUS.find((m) => m.label === menu)!.groups.map((g) => (
          <section key={g.heading} className="card">
            <LabFigure of={g.heading} />
            <h2>{g.heading}</h2>
            <QuestionList links={g.links} />
          </section>
        ))}
      </div>
    </PageTransition>
  );
}
