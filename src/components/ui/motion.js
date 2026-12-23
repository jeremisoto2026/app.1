import { useEffect, useLayoutEffect, useRef, useState } from "react";

export const prefersReducedMotion = () =>
  typeof window === "undefined" || typeof window.matchMedia !== "function"
  || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Highlight that slides to the pressed or selected button of its parent group.
// Its parent needs position: relative; the buttons sit above it.
export const TabIndicator = () => {
  const ref = useRef(null);

  const place = () => {
    const node = ref.current;
    const active = node?.parentElement?.querySelector('[aria-pressed="true"], [aria-selected="true"]');
    if (!node) return;
    if (!active) { node.style.opacity = "0"; return; }
    const { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = active;
    if (!width) return;
    // The first placement must not fly in from the corner.
    const first = !node.dataset.ready;
    if (first) node.style.transition = "none";
    node.style.opacity = "1";
    node.style.width = width + "px";
    node.style.height = height + "px";
    node.style.transform = `translate(${left}px, ${top}px)`;
    node.dataset.side = active.dataset.side || "";
    if (first) {
      node.getBoundingClientRect();
      node.style.transition = "";
      node.dataset.ready = "true";
    }
  };

  useLayoutEffect(place);
  useEffect(() => {
    if (typeof window.ResizeObserver !== "function") return undefined;
    const observer = new window.ResizeObserver(place);
    observer.observe(ref.current.parentElement);
    return () => observer.disconnect();
  }, []);

  return <span ref={ref} className="jjx-tab-indicator" aria-hidden="true" />;
};

// Counts from zero to a figure once. With play={false}, reduced motion or no
// browser support it simply shows the final figure.
export const AnimatedFigure = ({ value, format = String, play = true, duration = 650 }) => {
  const [shown, setShown] = useState(() => (play && value && !prefersReducedMotion() ? 0 : value));
  const settled = useRef(shown === value);

  useEffect(() => {
    if (settled.current) { setShown(value); return undefined; }
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, Math.max(0, now - start) / duration);
      if (progress === 1) { settled.current = true; setShown(value); return; }
      setShown(value * (1 - Math.pow(1 - progress, 4)));
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [value, duration]);

  return format(shown);
};
