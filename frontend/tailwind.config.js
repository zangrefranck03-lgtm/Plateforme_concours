/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Bleu nuit — fond studieux, sérieux, celui des soirées de révision
        encre: { DEFAULT: '#1D1B4C', 50: '#F1F1FA', 100: '#E5E5F1', 400: '#45427F', 600: '#312E6E', 900: '#100F2E' },
        or: { DEFAULT: '#FFB224', 100: '#FFF2D6', 400: '#FFC555', 600: '#A86400' },
        papier: '#F7F7FC',
        // États
        succes: '#137A55',
        erreur: '#C8372D',
        ardoise: '#5F6180',
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'sans-serif'],
        corps: ['"Plus Jakarta Sans"', 'sans-serif'],
        donnee: ['"Plus Jakarta Sans"', 'sans-serif'],
      },
      borderRadius: {
        sceau: '9999px',
        lg: '0.75rem',
        xl: '1rem',
        '2xl': '1.5rem',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'scale(0.9)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
    },
  },
  plugins: [],
};
