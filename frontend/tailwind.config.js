/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Mode Sombre (Control Center Dark Navy)
        navy: {
          950: '#060a14',
          900: '#0a1020',
          850: '#0e172c',
          800: '#14203d',
          700: '#1e2f56',
          600: '#2d447a',
        },
        // Mode Clair (SaaS Clean Light)
        slateLight: {
          bg: '#f4f7fb',
          surface: '#ffffff',
          surfaceSubtle: '#f8fafc',
          surfaceElevated: '#ffffff',
          border: '#e2e8f0',
          borderStrong: '#cbd5e1',
          textPrimary: '#0f172a',
          textSecondary: '#475569',
          textMuted: '#64748b',
        },
        cyber: {
          cyan: '#00f0ff',
          blue: '#2563eb',
          electric: '#0284c7',
          indigo: '#6366f1',
          emerald: '#10b981',
          amber: '#f59e0b',
          rose: '#f43f5e',
        }
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace', 'ui-monospace'],
      },
      gridTemplateColumns: {
        24: 'repeat(24, minmax(0, 1fr))',
        25: '48px repeat(24, minmax(0, 1fr))',
      },
      boxShadow: {
        'glow-cyan': '0 0 20px -5px rgba(0, 240, 255, 0.3)',
        'glow-blue': '0 0 20px -5px rgba(37, 99, 235, 0.25)',
        'glow-rose': '0 0 20px -5px rgba(244, 63, 94, 0.3)',
        'panel-dark': '0 4px 20px -2px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.05)',
        'panel-light': '0 4px 20px -2px rgba(15, 23, 42, 0.05), 0 0 0 1px rgba(226, 232, 240, 0.8)',
        'card-light': '0 1px 3px 0 rgba(0, 0, 0, 0.05), 0 1px 2px -1px rgba(0, 0, 0, 0.05)',
        'elevated-light': '0 10px 25px -3px rgba(15, 23, 42, 0.08), 0 4px 6px -4px rgba(15, 23, 42, 0.04)',
      }
    },
  },
  plugins: [],
}
