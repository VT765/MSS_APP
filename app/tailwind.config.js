/** @type {import('tailwindcss').Config} */
// Design tokens (Minimalism & Swiss style, brand navy). Use these names, not raw hex, in components.
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // Every colour is a theme variable (see src/index.css :root / .dark), so light and dark
      // mode come from the same class names.
      colors: {
        brand: {
          DEFAULT: "rgb(var(--brand) / <alpha-value>)", // fills: buttons, selected chips
          dark: "rgb(var(--brand-dark) / <alpha-value>)", // pressed
          600: "rgb(var(--brand-600) / <alpha-value>)", // hover
          tint: "rgb(var(--brand-tint) / <alpha-value>)", // soft selected background
          50: "rgb(var(--brand-tint) / <alpha-value>)",
          100: "rgb(var(--brand-100) / <alpha-value>)",
        },
        accent: "rgb(var(--accent) / <alpha-value>)", // brand-coloured TEXT and icons (lighter in dark mode)
        ink: {
          DEFAULT: "rgb(var(--ink) / <alpha-value>)", // main text
          muted: "rgb(var(--ink-muted) / <alpha-value>)", // secondary text (≥4.5:1 in both themes)
          line: "rgb(var(--line) / <alpha-value>)", // borders, dividers
        },
        canvas: "rgb(var(--canvas) / <alpha-value>)", // app background behind cards
        surface: "rgb(var(--surface) / <alpha-value>)", // cards, sheets, inputs, bars
        muted: { DEFAULT: "rgb(var(--muted) / <alpha-value>)", strong: "rgb(var(--muted-strong) / <alpha-value>)" }, // quiet fills, hover, skeletons
        "line-strong": "rgb(var(--line-strong) / <alpha-value>)",
        faint: "rgb(var(--faint) / <alpha-value>)", // placeholders, chevrons, inactive dots
        chrome: "rgb(var(--chrome) / <alpha-value>)", // dark bars: toasts, offline bar, PDF viewer header
        success: { DEFAULT: "rgb(var(--success) / <alpha-value>)", tint: "rgb(var(--success-tint) / <alpha-value>)" },
        warn: { DEFAULT: "rgb(var(--warn) / <alpha-value>)", tint: "rgb(var(--warn-tint) / <alpha-value>)" },
        danger: { DEFAULT: "rgb(var(--danger) / <alpha-value>)", tint: "rgb(var(--danger-tint) / <alpha-value>)" },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      borderRadius: { DEFAULT: "10px", lg: "14px", xl: "18px" },
      boxShadow: {
        card: "var(--shadow-card)",
        raised: "var(--shadow-raised)",
        nav: "var(--shadow-nav)",
      },
      transitionDuration: { fast: "120ms", base: "200ms" },
      keyframes: {
        "sheet-in": { from: { transform: "translateY(100%)" }, to: { transform: "translateY(0)" } },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "page-in": { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        "toast-in": { from: { opacity: "0", transform: "translateY(-8px) scale(.98)" }, to: { opacity: "1", transform: "none" } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
      },
      animation: {
        "sheet-in": "sheet-in 240ms cubic-bezier(.2,.8,.2,1)",
        "fade-in": "fade-in 200ms ease-out",
        "page-in": "page-in 220ms ease-out",
        "toast-in": "toast-in 200ms ease-out",
        shimmer: "shimmer 1.4s infinite",
      },
    },
  },
  plugins: [],
};
