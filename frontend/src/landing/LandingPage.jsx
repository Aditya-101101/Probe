import { useEffect, useRef } from "react";
import CtaSection from "./CtaSection.jsx";
import FeatureBento from "./FeatureBento.jsx";
import Hero from "./Hero.jsx";
import HowItWorks from "./HowItWorks.jsx";
import LandingNav from "./LandingNav.jsx";
import ProductPreview from "./ProductPreview.jsx";

export default function LandingPage({
  topicInput,
  onTopicChange,
  onStartResearch,
  isRunning,
  backendStatus,
  onLaunchWorkspace,
  onOpenActiveResearch,
  historyCount,
}) {
  const pageRef = useRef(null);

  useEffect(() => {
    const root = pageRef.current;
    if (!root) return undefined;

    const sections = root.querySelectorAll("[data-reveal]");
    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      sections.forEach((el) => el.classList.add("is-visible"));
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -30px 0px" }
    );

    sections.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="landing-page" ref={pageRef}>
      <LandingNav
        isRunning={isRunning}
        onLaunchWorkspace={onLaunchWorkspace}
        onOpenActiveResearch={onOpenActiveResearch}
      />

      <main id="top" className="landing-main">
        <Hero
          topicInput={topicInput}
          onTopicChange={onTopicChange}
          onStartResearch={onStartResearch}
          isRunning={isRunning}
          backendStatus={backendStatus}
          onOpenActiveResearch={onOpenActiveResearch}
        />

        <ProductPreview />

        <FeatureBento historyCount={historyCount} />

        <HowItWorks />

        <CtaSection
          isRunning={isRunning}
          onLaunchWorkspace={onLaunchWorkspace}
          onOpenActiveResearch={onOpenActiveResearch}
        />
      </main>
    </div>
  );
}
