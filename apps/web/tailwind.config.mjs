import typography from '@tailwindcss/typography';

/** @type {import('tailwindcss').Config} */
// Brand tokens mirror bingo-mobile-app/src/theme/ (colors.ts, fonts.ts), extended for web.
// See docs/features/marketing-website.md §9.
export default {
  content: ['./src/**/*.{astro,html,js,jsx,ts,tsx,md,mdx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          green: '#07901E', // primary CTA / "go / healthy"
          navy: '#03264F', // headings, dark sections
          coral: '#EF476F', // secondary accent / energy
          gold: '#FFD700', // points / badges / awards
          red: '#EF4444', // semantic error
        },
        // Playful bingo-cell accents
        bingo: {
          coral: '#EF476F',
          violet: '#8A74ED',
          sky: '#5DA9E9',
          lime: '#7ED957',
          mint: '#B7F4B9',
          gold: '#FFD700',
          forest: '#07901E',
          navy: '#03264F',
        },
      },
      fontFamily: {
        // Poppins for display/UI; Nunito for the playful "bingo" accent.
        sans: ['Poppins', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Poppins', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        accent: ['Nunito', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      maxWidth: {
        content: '1200px',
      },
      borderRadius: {
        xl: '1rem',
        '2xl': '1.5rem',
      },
      boxShadow: {
        card: '0 4px 24px -8px rgba(3, 38, 79, 0.16)',
        'card-lg': '0 16px 40px -12px rgba(3, 38, 79, 0.28)',
      },
    },
  },
  plugins: [typography],
};
