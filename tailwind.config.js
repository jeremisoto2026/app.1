/** @type {import('tailwindcss').Config} */

// JJXCAPITAL · Graphite. Every Tailwind colour resolves to a design token
// (see src/index.css), so legacy utility classes follow the light/dark themes.
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

const neutral = {
  50: token("ink"),
  100: token("ink"),
  200: token("ink-2"),
  300: token("ink-2"),
  400: token("ink-3"),
  500: token("ink-3"),
  600: token("ink-4"),
  700: token("rule-strong"),
  800: token("panel-2"),
  900: token("panel"),
  950: token("canvas"),
};

const family = (name) => ({
  50: token(`${name}-soft`),
  100: token(`${name}-soft`),
  200: token(`${name}-soft`),
  300: token(name),
  400: token(name),
  500: token(`${name}-strong`),
  600: token(`${name}-strong`),
  700: token(`${name}-strong`),
  800: token(`${name}-tint`),
  900: token(`${name}-tint`),
  950: token(`${name}-tint`),
  DEFAULT: token(name),
  strong: token(`${name}-strong`),
  soft: token(`${name}-soft`),
  tint: token(`${name}-tint`),
});

const stamp = family("stamp");
// Legacy violet/blue utilities are plain emphasis now, not a brand colour.
const note = {
  50: token("ink"), 100: token("ink"), 200: token("ink-2"), 300: token("ink-2"), 400: token("ink-2"),
  500: token("ink-4"), 600: token("ink-4"), 700: token("ink-4"), 800: token("panel-3"), 900: token("panel-3"), 950: token("panel-3"),
};
const gain = family("gain");
const loss = family("loss");
const caution = family("caution");

module.exports = {
  darkMode: ["class"],
  content: ["./src/**/*.{js,jsx,ts,tsx}", "./public/index.html"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)"],
        mono: ["var(--font-mono)"],
      },
      borderRadius: {
        sm: "4px",
        DEFAULT: "4px",
        md: "6px",
        lg: "6px",
        xl: "6px",
        "2xl": "8px",
        "3xl": "8px",
      },
      boxShadow: {
        sm: "0 1px 2px rgb(var(--shadow-color) / calc(var(--shadow-strength) * 0.6))",
        DEFAULT: "0 1px 3px rgb(var(--shadow-color) / var(--shadow-strength))",
        md: "0 4px 10px -2px rgb(var(--shadow-color) / var(--shadow-strength))",
        lg: "0 10px 24px -8px rgb(var(--shadow-color) / var(--shadow-strength))",
        xl: "0 18px 40px -16px rgb(var(--shadow-color) / var(--shadow-strength))",
        "2xl": "0 28px 60px -24px rgb(var(--shadow-color) / calc(var(--shadow-strength) * 1.3))",
      },
      colors: {
        white: token("ink"),
        black: token("canvas-deep"),
        gray: neutral,
        slate: neutral,
        zinc: neutral,
        neutral,
        stone: neutral,
        purple: note,
        violet: note,
        indigo: note,
        blue: note,
        sky: note,
        cyan: note,
        fuchsia: note,
        green: gain,
        emerald: gain,
        teal: gain,
        lime: gain,
        red: loss,
        rose: loss,
        pink: loss,
        amber: caution,
        yellow: caution,
        orange: caution,

        canvas: token("canvas"),
        panel: { DEFAULT: token("panel"), 2: token("panel-2"), 3: token("panel-3") },
        rule: { DEFAULT: token("rule"), strong: token("rule-strong") },
        ink: { DEFAULT: token("ink"), 2: token("ink-2"), 3: token("ink-3"), 4: token("ink-4") },
        stamp,
        gain,
        loss,
        caution,
        "on-stamp": token("on-stamp"),

        background: token("canvas"),
        foreground: token("ink"),
        card: { DEFAULT: token("panel"), foreground: token("ink") },
        popover: { DEFAULT: token("panel-2"), foreground: token("ink") },
        primary: { DEFAULT: token("action"), foreground: token("on-action") },
        secondary: { DEFAULT: token("panel-3"), foreground: token("ink") },
        muted: { DEFAULT: token("panel-3"), foreground: token("ink-3") },
        accent: { DEFAULT: token("panel-3"), foreground: token("ink") },
        destructive: { DEFAULT: token("loss-strong"), foreground: token("on-stamp") },
        border: token("rule"),
        input: token("rule-strong"),
        ring: token("ink-3"),
      },
      keyframes: {
        "accordion-down": { from: { height: "0" }, to: { height: "var(--radix-accordion-content-height)" } },
        "accordion-up": { from: { height: "var(--radix-accordion-content-height)" }, to: { height: "0" } },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
