// Motion vocabulary (design-system §11 durations, spring physics for anything that moves in space).
import type { Transition, Variants } from "motion/react";

/** UI elements that move: rows, cards, sheets. Settles in ~300 ms without overshoot that reads as wobble. */
export const spring: Transition = { type: "spring", stiffness: 420, damping: 36, mass: 0.9 };
/** Larger surfaces and illustrations: a softer arrival. */
export const springSoft: Transition = { type: "spring", stiffness: 210, damping: 26 };
/** Physical feedback: a card dropped on a column, a score picked. */
export const springPop: Transition = { type: "spring", stiffness: 600, damping: 22 };

export const fade: Transition = { duration: 0.2, ease: [0.2, 0, 0.38, 0.9] };

export const listItem: Variants = {
  initial: { opacity: 0, y: -8, height: 0 },
  animate: { opacity: 1, y: 0, height: "auto", transition: spring },
  exit: { opacity: 0, height: 0, transition: { duration: 0.18 } },
};

export const stagger = (delay = 0.04): Variants => ({
  animate: { transition: { staggerChildren: delay } },
});

export const rise: Variants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: springSoft },
};
