/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0B1220",
        surface: "#111A2E",
        primary: {
          DEFAULT: "#4F7CFF",
          50: "#EEF3FF",
          400: "#7B9EFF",
          500: "#4F7CFF",
          600: "#3F66E0",
          700: "#3050B7",
        },
        accent: "#22D3EE",
        success: "#22C55E",
        warning: "#FACC15",
        danger: "#EF4444",
        text: {
          DEFAULT: "#E5E7EB",
          muted: "#94A3B8",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Poppins", "Inter", "sans-serif"],
        mono: ["'Roboto Mono'", "ui-monospace", "monospace"],
      },
      borderRadius: { xl: "12px", "2xl": "16px" },
      backgroundImage: {
        "glass":
          "linear-gradient(135deg, rgba(79,124,255,0.06) 0%, rgba(34,211,238,0.04) 100%)",
        "primary-grad":
          "linear-gradient(135deg, #4F7CFF 0%, #22D3EE 100%)",
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(79,124,255,0.25), 0 8px 30px -8px rgba(79,124,255,0.45)",
      },
    },
  },
  plugins: [],
};
