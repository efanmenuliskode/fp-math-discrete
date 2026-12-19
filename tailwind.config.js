/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#f9f9f9',
        'soft-cloud': '#fffafd',
        ink: '#111111',
        'sunset-pop': '#ff891f',
        'cool-indigo': '#2758a8',
        'cobalt-pulse': '#0c21a4',
        'poppy-flame': '#ca0021',
        'sage-mist': '#d6ead9',
        'blue-haze': '#cbe8ff',
        'blue-breeze': '#b8c7f8',
        'spring-field': '#d4d67d',
      },
      fontFamily: {
        sans: ['Poppins', 'system-ui', 'sans-serif'],
        serif: ['Merriweather', 'Georgia', 'serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        brutal: '4px 4px 0px #111111',
        'brutal-sm': '2px 2px 0px #111111',
        'brutal-md': '3px 3px 0px #111111',
        'brutal-lg': '6px 6px 0px #111111',
        'brutal-red': '4px 4px 0px #ca0021',
      },
    },
  },
  plugins: [],
};
