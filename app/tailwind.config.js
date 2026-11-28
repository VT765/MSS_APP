/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#1E3A8A", // primary blue
          dark: "#172E6E",
          tint: "#EFF4FF", // light blue background
        },
        ink: {
          DEFAULT: "#0F172A", // near-black text
          muted: "#475569", // secondary text
          line: "#E2E8F0", // borders
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      borderRadius: { DEFAULT: "8px" },
    },
  },
  plugins: [],
};
