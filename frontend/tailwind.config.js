/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Bleu nuit — fond studieux, sérieux, celui des soirées de révision
        encre: {
          DEFAULT: '#14213D',
          50: '#EEF1F7',
          100: '#D4DBE8',
          400: '#3A4A6B',
          600: '#1C2B4A',
          900: '#0B1526',
        },
        // Or — la couleur du diplôme, du sceau, de la réussite
        or: {
          DEFAULT: '#E8A33D',
          100: '#FCEDD2',
          400: '#EFB35F',
          600: '#C77F1F',
        },
        // Papier — fond clair chaud, pas le crème générique
        papier: '#FAF6EF',
        // États
        succes: '#2D6A4F',
        erreur: '#C1432A',
        ardoise: '#5C6470',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'sans-serif'],
        corps: ['"Work Sans"', 'sans-serif'],
        donnee: ['"IBM Plex Mono"', 'monospace'],
      },
      borderRadius: {
        sceau: '9999px',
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
