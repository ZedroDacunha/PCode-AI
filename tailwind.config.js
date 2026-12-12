/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#0d1117',
        panel: '#161b22',
        line: '#30363d',
        ink: '#e6edf3',
        muted: '#98a4b3',
        terminal: '#3fb950',
        mint: '#67e48b',
        cyan: '#58a6ff',
        amber: '#d29922',
        danger: '#f85149',
      },
      fontFamily: {
        mono: ['"JetBrains Mono"', '"JetBrains Mono Variable"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
}
