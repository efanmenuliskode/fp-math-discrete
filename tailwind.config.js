/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'rgb(var(--rgb-canvas) / <alpha-value>)',
        surface: 'rgb(var(--rgb-surface) / <alpha-value>)',
        'surface-subtle': 'rgb(var(--rgb-surface-subtle) / <alpha-value>)',
        'soft-cloud': 'rgb(var(--rgb-soft-cloud) / <alpha-value>)',
        ink: 'rgb(var(--rgb-ink) / <alpha-value>)',
        fg: 'rgb(var(--rgb-fg) / <alpha-value>)',
        'fg-muted': 'rgb(var(--rgb-fg-muted) / <alpha-value>)',
        'accent-fg': 'rgb(var(--rgb-accent-fg) / <alpha-value>)',
        'sunset-pop': 'rgb(var(--rgb-sunset-pop) / <alpha-value>)',
        'cool-indigo': 'rgb(var(--rgb-cool-indigo) / <alpha-value>)',
        'cobalt-pulse': 'rgb(var(--rgb-cobalt-pulse) / <alpha-value>)',
        'poppy-flame': 'rgb(var(--rgb-poppy-flame) / <alpha-value>)',
        'sage-mist': 'rgb(var(--rgb-sage-mist) / <alpha-value>)',
        'blue-haze': 'rgb(var(--rgb-blue-haze) / <alpha-value>)',
        'blue-breeze': 'rgb(var(--rgb-blue-breeze) / <alpha-value>)',
        'spring-field': 'rgb(var(--rgb-spring-field) / <alpha-value>)',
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
