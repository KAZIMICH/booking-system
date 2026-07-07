import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        verde: {
          DEFAULT: "#1F4D3A",
          deep:    "#16382A",
          soft:    "#2A6950",
        },
        gold: {
          DEFAULT: "#C7A76C",
          soft:    "#D8BE8E",
        },
        cream: "#F5F1E8",
        ink:   "#1B1B1B",
        "verde-line":    "#D9D1C2",
        "verde-surface": "#FBF8F2",
        danger:  "#A64646",
        warning: "#B97A2D",
        success: "#2F6B4F",
      },
      fontFamily: {
        serif: ["var(--font-cormorant)", "Georgia", "serif"],
        sans:  ["var(--font-manrope)", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
