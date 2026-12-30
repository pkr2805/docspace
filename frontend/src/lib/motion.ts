import { useEffect, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 * Scroll-triggered staggered reveal for cards/sections.
 * Strictly gated behind `prefers-reduced-motion: no-preference` via `gsap.matchMedia()`.
 * Uses `once: true` so elements never disappear when scrolling back up.
 */
export function useScrollRevealBatch(
  containerRef: RefObject<HTMLElement | null>,
  selector: string,
  dependencyKey: string | number
) {
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const elements = gsap.utils.toArray<HTMLElement>(selector, container);
      if (elements.length === 0) return;

      gsap.set(elements, { opacity: 0, y: 16 });

      ScrollTrigger.batch(elements, {
        start: "top 92%",
        once: true,
        onEnter: (batch) => {
          gsap.to(batch, {
            opacity: 1,
            y: 0,
            duration: 0.45,
            ease: "power2.out",
            stagger: 0.05,
            clearProps: "transform,opacity",
          });
        },
      });

      ScrollTrigger.refresh();
    });

    return () => {
      mm.revert();
    };
  }, [containerRef, selector, dependencyKey]);
}

/**
 * Scroll-linked reading progress hairline (`scaleX`) and sticky chrome elevation.
 * Respects `prefers-reduced-motion: reduce`.
 */
export function useScrollProgressHairline(barRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;

    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.set(bar, { scaleX: 0, transformOrigin: "left center" });
      gsap.to(bar, {
        scaleX: 1,
        ease: "none",
        scrollTrigger: {
          start: "top top",
          end: "max",
          scrub: 0.25,
        },
      });
    });

    mm.add("(prefers-reduced-motion: reduce)", () => {
      gsap.set(bar, { scaleX: 0, opacity: 0 });
    });

    return () => {
      mm.revert();
    };
  }, [barRef]);
}

/**
 * Subtle sticky bar elevation toggle when the page scrolls past a threshold.
 */
export function useScrollElevation(
  targetRef: RefObject<HTMLElement | null>,
  activeClass = "shadow-sm"
) {
  useEffect(() => {
    const el = targetRef.current;
    if (!el) return;

    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      ScrollTrigger.create({
        start: "top+=12 top",
        onEnter: () => el.classList.add(activeClass),
        onLeaveBack: () => el.classList.remove(activeClass),
      });
    });

    return () => {
      el.classList.remove(activeClass);
      mm.revert();
    };
  }, [targetRef, activeClass]);
}
