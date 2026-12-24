import React, { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../ui/motion";

// Words rise one after another out of a hidden edge. The text stays intact for
// screen readers and search because the words keep their spaces.
export const Words = ({ children, from = 0 }) => String(children).split(" ").map((word, index) => (
  <React.Fragment key={index}>
    {index > 0 && " "}
    <span className="jjx-word"><span style={{ "--w": from + index }}>{word}</span></span>
  </React.Fragment>
));

const COLUMNS = 74;
const ROWS = 26;
const FRAME = 1000 / 40;

// A sheet of gold dots that rolls like a slow sea. Plain 2D canvas: it stops off
// screen, in a hidden tab, when paused, and is a still picture under reduced motion.
export const GoldWave = ({ paused = false, theme }) => {
  const ref = useRef(null);
  const clock = useRef(0);

  useEffect(() => {
    const canvas = ref.current;
    const context = typeof window.ResizeObserver === "function" ? canvas?.getContext?.("2d") : null;
    if (!context) return undefined;
    const still = paused || prefersReducedMotion();
    const gold = window.getComputedStyle(canvas).getPropertyValue("--gold").trim().split(/\s+/).join(",");
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    let visible = false;

    const draw = () => {
      context.clearRect(0, 0, width, height);
      const time = clock.current;
      for (let row = 0; row < ROWS; row += 1) {
        const depth = row / (ROWS - 1);
        const near = depth * depth;
        const spread = width * (1.05 + near * 1.1);
        const base = height * (0.24 + near * 0.72);
        const lift = 9 + near * 34;
        const size = 1 + near * 2.3;
        for (let column = 0; column < COLUMNS; column += 1) {
          const across = column / (COLUMNS - 1) - 0.5;
          const wave = Math.sin(across * 11 + time * 0.9 + row * 0.34) + Math.sin(across * 5 - time * 0.55 + row * 0.5);
          const x = width / 2 + across * spread;
          if (x < -4 || x > width + 4) continue;
          context.fillStyle = `rgba(${gold},${(0.2 + near * 0.34 + Math.max(0, wave) * 0.22).toFixed(2)})`;
          context.fillRect(x, base - wave * lift * 0.5, size, size);
        }
      }
    };
    const loop = (now) => {
      frame = window.requestAnimationFrame(loop);
      if (now - last < FRAME) return;
      clock.current += Math.min(now - last, 80) / 1000;
      last = now;
      draw();
    };
    const run = () => {
      window.cancelAnimationFrame(frame);
      if (visible && !still) frame = window.requestAnimationFrame(loop);
    };

    const sizes = new window.ResizeObserver(() => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    });
    const sight = new window.IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); });
    sizes.observe(canvas);
    sight.observe(canvas);
    return () => {
      window.cancelAnimationFrame(frame);
      sizes.disconnect();
      sight.disconnect();
    };
  }, [paused, theme]);

  return <canvas ref={ref} className="gold-wave" aria-hidden="true" />;
};

// Rising candles behind the closing call. Decorative: they carry no price. They are
// plain boxes, not SVG: animated SVG is repainted every frame and stalled Chrome.
const CANDLES = Array.from({ length: 34 }, (_, i) => {
  const left = i * 30 + 8;
  const body = 16 + Math.abs(Math.sin(i * 2.3)) * 34;
  const bottom = 84 + i * 3.4 + Math.sin(i * 1.7) * 9 + Math.sin(i * 0.6) * 12 - body;
  const fade = 1 - Math.min(left, 1008 - left) / 330;
  return { i, left, body, bottom, fade, down: Math.sin(i * 2.9) > 0.45 };
  // The middle fades out behind the text, so nothing is drawn there.
}).filter(({ fade }) => fade > 0);
export const Candles = () => (
  <span className="gold-candles" aria-hidden="true">
    {CANDLES.map(({ i, left, body, bottom, fade, down }) => (
      <i
        key={i}
        className={down ? "is-down" : undefined}
        style={{ "--i": i, left: (left / 10.2).toFixed(2) + "%", bottom: Math.round(bottom * 1.3), height: Math.round(body * 1.6), opacity: (fade * 0.24).toFixed(3) }}
      />
    ))}
  </span>
);
