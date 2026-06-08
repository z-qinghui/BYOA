/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive) / <alpha-value>)",
          foreground: "hsl(var(--destructive-foreground) / <alpha-value>)",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        // AICC Design System Colors
        'void': '#050508',
        'void-secondary': '#0A0A12',
        'void-tertiary': '#0F1119',
        'cyan': '#38F8FF',
        'cyan-dim': 'rgba(56,248,255,0.12)',
        'purple': '#7B61FF',
        'green': '#00E5A0',
        'orange': '#FFB020',
        'red': '#FF4757',
        'text-primary': '#F0F2FF',
        'text-secondary': '#8892A8',
        'text-tertiary': '#4A5068',
      },
      fontFamily: {
        display: ['"Space Grotesk"', '"Noto Sans SC"', 'sans-serif'],
        body: ['"Noto Sans SC"', '"Inter"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      borderRadius: {
        xl: "calc(var(--radius) + 4px)",
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        xs: "calc(var(--radius) - 6px)",
      },
      boxShadow: {
        xs: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
        'glass': '0 0 40px rgba(56,248,255,0.04), inset 0 1px 0 rgba(255,255,255,0.02)',
        'glass-hover': '0 0 60px rgba(56,248,255,0.08), inset 0 1px 0 rgba(255,255,255,0.04)',
        'glow-cyan': '0 0 20px rgba(56,248,255,0.3)',
        'glow-green': '0 0 8px #00E5A0, 0 0 16px rgba(0,229,160,0.4)',
        'nav-scroll': '0 4px 30px rgba(0,0,0,0.3)',
      },
      spacing: {
        'xs': '4px',
        'sm': '8px',
        'md': '16px',
        'lg': '24px',
        'xl': '40px',
        '2xl': '64px',
        '3xl': '96px',
      },
      keyframes: {
        "gradientSweep": {
          "0%": { backgroundPosition: "0% 50%" },
          "100%": { backgroundPosition: "100% 50%" },
        },
        "statusPulse": {
          "0%": { transform: "scale(1)", opacity: "1" },
          "100%": { transform: "scale(2)", opacity: "0" },
        },
        "float": {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-4px)" },
        },
        "chevronBounce": {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(8px)" },
        },
        "ringPulse": {
          "0%": { transform: "scale(0.5)", opacity: "1" },
          "100%": { transform: "scale(2.5)", opacity: "0" },
        },
        "gridPulse": {
          "0%, 100%": { opacity: "0.04" },
          "50%": { opacity: "0.1" },
        },
        "dataFlow": {
          "0%": { strokeDashoffset: "100" },
          "100%": { strokeDashoffset: "0" },
        },
      },
      animation: {
        "gradient-sweep": "gradientSweep 4s ease-in-out infinite alternate",
        "status-pulse": "statusPulse 2s ease-out infinite",
        "float": "float 3s ease-in-out infinite",
        "chevron-bounce": "chevronBounce 2s ease-in-out infinite",
        "ring-pulse": "ringPulse 2.5s ease-out infinite",
        "grid-pulse": "gridPulse 4s ease-in-out infinite",
        "data-flow": "dataFlow 2s linear infinite",
      },
    },
  },
  plugins: [],
}
