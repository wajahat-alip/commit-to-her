/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          deep: '#070913',
          zenith: '#111528',
        },
        twilight: {
          low: '#2A1E30',
          high: '#4A2C3B',
        },
        rose: {
          dusty: '#E68A99',
          blush: '#F9D5DC',
        },
        gold: {
          champagne: '#F2CFA0',
        },
        ivory: {
          warm: '#FAF2E6',
        },
        wax: {
          crimson: '#9E2A3B',
        },
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
        urdu: ['"Noto Nastaliq Urdu"', 'serif'],
        jp: ['"Noto Serif JP"', 'serif'],
      },
    },
  },
  plugins: [],
};
