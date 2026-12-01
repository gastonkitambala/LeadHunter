import type { Config } from "tailwindcss";

/**
 * Graphite ramp with one amber accent. Status is not a color system of its own:
 * severity reads through the map-legend marker (see components/StatusMarker.tsx).
 */
const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: {
          deep: "#0f0f10",
          base: "#141415",
          card: "#19191b",
          raised: "#232325",
          hover: "#2a2a2d",
        },
        line: "rgba(237, 237, 237, 0.08)",
        "line-strong": "rgba(237, 237, 237, 0.14)",
        fg: {
          DEFAULT: "#ededed",
          secondary: "#a1a1a6",
          muted: "#85858b",
        },
        accent: {
          DEFAULT: "#f5a524",
          hover: "#f8b54a",
          ink: "#141415",
        },
        positive: "#4cc38a",
        negative: "#e5484d",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
        display: ["var(--font-display)", "var(--font-sans)", "system-ui", "sans-serif"],
      },
      fontSize: {
        meta: ["12px", "16px"],
        caption: ["13px", "20px"],
        body: ["14px", "20px"],
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      animation: {
        enter: "enter 400ms cubic-bezier(0.22, 1, 0.36, 1) both",
        fade: "fade 200ms cubic-bezier(0.22, 1, 0.36, 1) both",
      },
      keyframes: {
        enter: {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        fade: {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
      },
      boxShadow: {
        highlight: "inset 0 1px 0 rgba(255, 255, 255, 0.06)",
        button: "inset 0 1px 0 rgba(255, 255, 255, 0.18)",
        float: "0 16px 48px rgba(0, 0, 0, 0.5)",
      },
    },
  },
  plugins: [],
};

export default config;
