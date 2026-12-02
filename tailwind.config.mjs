/** @type {import('tailwindcss').Config} */
const config = {
  content: ['./src/**/*.{js,jsx,ts,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        // Palette reprise du logo : bleu profond (#034ea1) et cyan (#17c3fb).
        cameroon: {
          blue: '#034ea1',
          cyan: '#17c3fb',
          // Alias conservés pour les anciens usages : « green » est désormais le bleu
          // de la marque, « red » sert uniquement aux actions destructives.
          green: '#034ea1',
          red: '#ce1126',
          yellow: '#fcd116',
        },
        brand: {
          50: '#eff7ff',
          100: '#dbedff',
          200: '#bfe0ff',
          300: '#8ecbfe',
          400: '#5cb4fc',
          500: '#17c3fb',
          600: '#07aeee',
          700: '#0284c7',
          800: '#075985',
          900: '#0c4a6e',
          950: '#034ea1',
        },
        ink: {
          50: '#f2f6fc',
          100: '#e3ecf7',
          200: '#c8d8ec',
          300: '#9db9d9',
          400: '#6b92c1',
          500: '#4874a6',
          600: '#345b89',
          700: '#2b4a70',
          800: '#1d3554',
          900: '#0f2242',
          950: '#081634',
        },
      },
    },
  },
  // Le thème sombre est piloté par la classe `dark` posée sur <html>,
  // ce qui permet au serveur de rendre directement la bonne palette.
  darkMode: 'class',
  plugins: [],
}
export default config
