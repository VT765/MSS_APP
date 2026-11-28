/** @type {import('tailwindcss').Config} */
// Design tokens (Minimalism & Swiss style, brand navy). Use these names, not raw hex, in components.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#1E3A8A", // primary
          dark: "#172E6E", // pressed
          tint: "#EFF4FF", // selected / soft background
          50: "#EFF4FF",
          100: "#DBE6FE",
          600: "#2547A8",
        },
        ink: {
          DEFAULT: "#0F172A", // text
          muted: "#475569", // secondary text (≥4.5:1 on white and canvas)
          line: "#E2E8F0", // borders
        },
        canvas: "#F4F6FB", // app background behind cards
        success: { DEFAULT: "#15803D", tint: "#ECFDF3" },
        warn: { DEFAULT: "#B45309", tint: "#FFFBEB" },
        danger: { DEFAULT: "#B91C1C", tint: "#FEF2F2" },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      borderRadius: { DEFAULT: "10px", lg: "14px", xl: "18px" },
      boxShadow: {
        card: "0 1px 2px rgba(15,23,42,.04), 0 1px 3px rgba(15,23,42,.06)",
        raised: "0 8px 24px rgba(15,23,42,.10)",
        nav: "0 -1px 0 rgba(15,23,42,.06), 0 -6px 20px rgba(15,23,42,.05)",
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
