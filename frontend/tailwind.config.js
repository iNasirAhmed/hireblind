/** @type {import('tailwindcss').Config} */
const token = (name) => `hsl(var(--${name}))`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    fontFamily: {
      sans: ['"Geist Variable"', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
      // Display face for marketing headlines only; the application itself is set in the sans.
      serif: ['"Newsreader Variable"', 'Georgia', 'serif'],
      mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
    },
    extend: {
      // Sized for people who read these screens all day: body text at 15px, nothing below 13px.
      fontSize: {
        xs: ['13px', { lineHeight: '18px' }],
        sm: ['14px', { lineHeight: '21px' }],
        base: ['15px', { lineHeight: '24px' }],
        md: ['16px', { lineHeight: '26px' }],
        lg: ['18px', { lineHeight: '28px' }],
        xl: ['20px', { lineHeight: '28px' }],
        '2xl': ['24px', { lineHeight: '32px' }],
        '3xl': ['30px', { lineHeight: '38px' }],
        '4xl': ['38px', { lineHeight: '46px' }],
        '5xl': ['48px', { lineHeight: '54px' }],
        '6xl': ['60px', { lineHeight: '64px' }],
      },
      borderRadius: {
        lg: 'calc(var(--radius) + 2px)',
        md: 'var(--radius)',
        sm: 'calc(var(--radius) - 2px)',
      },
      colors: {
        background: token('background'),
        foreground: token('foreground'),
        card: { DEFAULT: token('card'), foreground: token('card-foreground') },
        popover: { DEFAULT: token('popover'), foreground: token('popover-foreground') },
        primary: { DEFAULT: token('primary'), foreground: token('primary-foreground') },
        secondary: { DEFAULT: token('secondary'), foreground: token('secondary-foreground') },
        muted: { DEFAULT: token('muted'), foreground: token('muted-foreground') },
        accent: { DEFAULT: token('accent'), foreground: token('accent-foreground') },
        destructive: { DEFAULT: token('destructive'), foreground: token('destructive-foreground') },
        brand: { DEFAULT: token('brand'), foreground: token('brand-foreground'), subtle: token('brand-subtle') },
        success: { DEFAULT: token('success'), subtle: token('success-subtle') },
        warning: { DEFAULT: token('warning'), subtle: token('warning-subtle') },
        danger: { DEFAULT: token('danger'), subtle: token('danger-subtle') },
        border: token('border'),
        input: token('input'),
        ring: token('ring'),
      },
      // Floating surfaces arrive quickly and quietly. Reduced-motion users get none (see index.css).
      keyframes: {
        pop: { from: { opacity: '0', transform: 'translateY(4px) scale(0.98)' }, to: { opacity: '1', transform: 'none' } },
        fade: { from: { opacity: '0' }, to: { opacity: '1' } },
        rise: { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } },
        grow: { from: { transform: 'scaleX(0)' }, to: { transform: 'none' } },
        'grow-up': { from: { transform: 'scaleY(0)' }, to: { transform: 'none' } },
      },
      animation: {
        pop: 'pop 140ms cubic-bezier(0.16, 1, 0.3, 1)',
        fade: 'fade 140ms ease-out',
        rise: 'rise 420ms cubic-bezier(0.16, 1, 0.3, 1) backwards',
        grow: 'grow 700ms cubic-bezier(0.16, 1, 0.3, 1) backwards',
        'grow-up': 'grow-up 700ms cubic-bezier(0.16, 1, 0.3, 1) backwards',
      },
      boxShadow: {
        // One elevation for floating surfaces; cards are flat with a border.
        overlay: '0 8px 24px -8px hsl(222 22% 11% / 0.18), 0 1px 2px hsl(222 22% 11% / 0.06)',
      },
    },
  },
  plugins: [],
};
