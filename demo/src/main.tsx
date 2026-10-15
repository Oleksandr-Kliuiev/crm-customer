import { MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DemoApp } from "./app/DemoApp";
import { ConceptPage } from "./concept/ConceptPage";
import { useStore } from "./lib/store";
import "./styles.css";

function Root() {
  const view = useStore((s) => s.view);
  // reducedMotion="user": springs and layout animations become instant when the viewer asks for less motion.
  return <MotionConfig reducedMotion="user">{view === "demo" ? <DemoApp /> : <ConceptPage />}</MotionConfig>;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
