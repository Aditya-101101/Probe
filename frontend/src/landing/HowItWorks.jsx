import { useState } from "react";
import { HOW_IT_WORKS_STEPS } from "./content.js";

export default function HowItWorks() {
  const [activeStepId, setActiveStepId] = useState("discover");

  const activeHowStep =
    HOW_IT_WORKS_STEPS.find((step) => step.id === activeStepId) ||
    HOW_IT_WORKS_STEPS[0];

  return (
    <section
      id="how-it-works"
      className="landing-section reveal-section"
      data-reveal
    >
      <div className="section-intro">
        <span className="visual-badge">Workflow</span>
        <h2 className="section-heading">From a question to understanding.</h2>
        <p className="section-subtitle">
          Select any stage to see how the four agents collaborate.
        </p>
      </div>

      <div className="stepper-layout">
        <div className="stepper-track" role="tablist" aria-label="Research stages">
          {HOW_IT_WORKS_STEPS.map((step) => {
            const isSelected = step.id === activeStepId;
            return (
              <button
                key={step.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`stepper-step ${isSelected ? "is-selected" : ""}`}
                onClick={() => setActiveStepId(step.id)}
              >
                <span className="stepper-index">{step.number}</span>
                <span className="stepper-copy">
                  <strong>
                    {step.number} — {step.title}
                  </strong>
                  <span>{step.short}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="stepper-detail-panel" role="tabpanel">
          <div className="stepper-detail-top">
            <span className="stepper-detail-badge">
              Stage {activeHowStep.number} · {activeHowStep.agent}
            </span>
            <h3>{activeHowStep.title}</h3>
          </div>
          <p>{activeHowStep.detail}</p>
        </div>
      </div>
    </section>
  );
}
