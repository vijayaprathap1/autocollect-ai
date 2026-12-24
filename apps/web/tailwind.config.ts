import type { Config } from "tailwindcss";

/**
 * Design tokens live in src/index.css as RGB triples so Tailwind's opacity
 * modifiers work (bg-primary/10). Tenant branding overrides --color-primary at
 * runtime (Layout.tsx), so never hard-code the brand colour in components.
 */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        bg: "rgb(var(--bg) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        subtle: "rgb(var(--subtle) / <alpha-value>)",
        line: "rgb(var(--line) / <alpha-value>)",
        primary: {
          DEFAULT: "rgb(var(--color-primary) / <alpha-value>)",
          hover: "rgb(var(--color-primary-hover) / <alpha-value>)",
        },
        accent: "rgb(var(--accent) / <alpha-value>)",
        success: "rgb(var(--success) / <alpha-value>)",
        warning: "rgb(var(--warning) / <alpha-value>)",
        danger: "rgb(var(--danger) / <alpha-value>)",
        info: "rgb(var(--info) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
        muted: "rgb(var(--muted) / <alpha-value>)",
        // Sidebar / marketing dark surfaces
        rail: "rgb(var(--rail) / <alpha-value>)",
        paper: "#F6F7FB",
        navy: "#0B1020",
      },
      borderRadius: {
        DEFAULT: "10px",
        xl: "14px",
        "2xl": "18px",
      },
      boxShadow: {
        card: "var(--shadow)",
        lift: "var(--shadow-lift)",
        glow: "0 0 0 1px rgb(var(--color-primary) / 0.25), 0 8px 24px -6px rgb(var(--color-primary) / 0.45)",
      },
      keyframes: {
        rise: { from: { opacity: "0", transform: "translateY(10px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        fade: { from: { opacity: "0" }, to: { opacity: "1" } },
        pop: { from: { opacity: "0", transform: "scale(0.97) translateY(-4px)" }, to: { opacity: "1", transform: "scale(1) translateY(0)" } },
        shimmer: { "0%": { backgroundPosition: "-400px 0" }, "100%": { backgroundPosition: "400px 0" } },
        draw: { from: { strokeDashoffset: "1" }, to: { strokeDashoffset: "0" } },
      },
      animation: {
        rise: "rise 0.6s cubic-bezier(0.2, 0.7, 0.2, 1) both",
        fade: "fade 0.25s ease-out both",
        pop: "pop 0.18s cubic-bezier(0.2, 0.7, 0.2, 1) both",
        shimmer: "shimmer 1.4s linear infinite",
        draw: "draw 1.1s cubic-bezier(0.4, 0, 0.2, 1) both",
      },
      fontFamily: {
        sans: ["Inter Variable", "Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "system-ui", "sans-serif"],
        display: ["Inter Variable", "Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
