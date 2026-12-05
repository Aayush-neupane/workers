"use client";

import { useEffect, useRef } from "react";

/**
 * Below-the-fold reveal. The element is only armed after mount when it starts
 * off-screen, so above-the-fold content never flashes and no-JS content stays
 * visible. Motion is opacity + translate only; reduced motion is left alone.
 */
export function Reveal({
  children,
  className = "",
  delay = 0,
  variant = "rise",
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  variant?: "rise" | "image";
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window)) return;

    const rect = element.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92) return;

    const armed = variant === "image" ? "reveal-image-armed" : "reveal-armed";
    const shown = variant === "image" ? "reveal-image-in" : "reveal-in";

    element.style.setProperty("--reveal-delay", `${delay}ms`);
    element.classList.add(armed);

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          element.classList.add(shown);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [delay, variant]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
