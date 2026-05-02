import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#17202a",
        cloud: "#f6f8fb",
        teal: "#0f766e",
        amber: "#b45309"
      }
    }
  },
  plugins: []
};

export default config;
