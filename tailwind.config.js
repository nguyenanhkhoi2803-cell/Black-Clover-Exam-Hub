/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#111326',
        violet: { 50: '#f4f1ff', 100: '#e9e3ff', 500: '#7960e8', 600: '#684bd8', 700: '#5036b4', 900: '#211845' },
        gold: { 300: '#f7d68c', 400: '#edbd62', 500: '#d99c36' },
      },
      boxShadow: { soft: '0 14px 40px rgba(31, 24, 74, .08)' },
      fontFamily: { display: ['Nunito Sans', 'Inter', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
};
