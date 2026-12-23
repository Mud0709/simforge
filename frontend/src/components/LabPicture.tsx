import { ThemeImage } from "./ThemeImage";

/** One page of each lab after a run, and the pages the questions are about. */
const PICTURES: Record<string, { name: string; width: number; height: number; alt: string }> = {
  Physics: {
    name: "lab-physics",
    width: 752,
    height: 470,
    alt: "A planet on its orbit round a star.",
  },
  Economics: {
    name: "lab-economics",
    width: 582,
    height: 310,
    alt: "Consumption over 100 years, with and without more saving.",
  },
  Quant: {
    name: "lab-quant",
    width: 574,
    height: 414,
    alt: "A trading rule's equity beside simply holding.",
  },
  Projectile: {
    name: "step-launch",
    width: 852,
    height: 470,
    alt: "A ball's path from the cannon to where it lands.",
  },
  Experiments: {
    name: "experiments",
    width: 480,
    height: 203,
    alt: "Two saved runs, each with a name.",
  },
  IB: {
    name: "lab-ib",
    width: 582,
    height: 310,
    alt: "A demand curve moving right along a supply curve.",
  },
};

export function LabPicture({ lab }: { lab: keyof typeof PICTURES }) {
  const picture = PICTURES[lab];
  return picture ? <ThemeImage {...picture} /> : null;
}
