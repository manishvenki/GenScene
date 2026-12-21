/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        gs: {
          bg: "#090B16",
          surface: "#14182A",
          "surface-2": "#1A1F36",
          border: "#252B46",
          primary: "#8057F5",
          secondary: "#3A8DFF",
          accent: "#C56AFF",
          text: "#F7F7FC",
          muted: "#969CB3",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
      },
    },
  },
  plugins: [],
};
