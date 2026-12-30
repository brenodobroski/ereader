/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: '#F8F2EA',
          cream: '#F0E8DE',
          ink: '#1B2127',
          light: '#ACAFB2',
          mid: '#808590',
          mint: '#9BC0B4',
          muted: '#686D77',
          navy: '#303643',
          pale: '#D8D9DA',
          red: '#EE2824',
          'red-deep': '#B42318',
          'red-tint': '#FDEDEC',
          slate: '#555C6A',
          white: '#FFFFFF',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['Literata', 'Georgia', 'serif'],
        classic: ['Merriweather', 'Georgia', 'serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        soft: '0 8px 24px -8px rgba(27, 33, 39, 0.10)',
        card: '0 4px 16px -4px rgba(27, 33, 39, 0.08)',
        pill: '0 6px 20px -4px rgba(27, 33, 39, 0.18)',
      },
    },
  },
  plugins: [],
};