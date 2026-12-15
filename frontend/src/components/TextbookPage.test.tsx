import { render, screen } from "@testing-library/react";

import { Figure, TextbookPage } from "./TextbookPage";

describe("TextbookPage", () => {
  it("renders the lede, the status and the children", () => {
    render(
      <TextbookPage lede={<p>Hang a mass on a spring.</p>} status="Run abc, saved.">
        <section aria-label="Body">the rest of the page</section>
      </TextbookPage>,
    );
    expect(screen.getByText("Hang a mass on a spring.")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Body" })).toHaveTextContent("the rest of the page");
  });

  it("puts the status in a polite live region", () => {
    render(
      <TextbookPage lede="lede" status="Updating…">
        child
      </TextbookPage>,
    );
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("Updating…");
  });

  it("renders the margin only when one is given", () => {
    const { rerender, container } = render(
      <TextbookPage lede="lede" status="">
        child
      </TextbookPage>,
    );
    expect(container.querySelector(".tb-margin")).toBeNull();
    expect(screen.queryByText("worked formulas")).toBeNull();

    rerender(
      <TextbookPage lede="lede" margin={<p>worked formulas</p>} status="">
        child
      </TextbookPage>,
    );
    expect(container.querySelector("aside.tb-margin")).toHaveTextContent("worked formulas");
  });

  it("renders no margin for a false margin (no result yet)", () => {
    const { container } = render(
      <TextbookPage lede="lede" margin={false} status="">
        child
      </TextbookPage>,
    );
    expect(container.querySelector(".tb-margin")).toBeNull();
  });
});

describe("Figure", () => {
  it("renders a figure whose caption starts with 'Figure N.'", () => {
    render(
      <Figure n={3} caption="Displacement against time.">
        <div role="img" aria-label="chart" />
      </Figure>,
    );
    const figure = screen.getByRole("figure");
    expect(figure).toContainElement(screen.getByRole("img", { name: "chart" }));
    const caption = figure.querySelector("figcaption")!;
    expect(caption).toHaveTextContent(/^Figure 3\. Displacement against time\.$/);
  });
});
