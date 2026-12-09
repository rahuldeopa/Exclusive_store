export const KINDLE_THEMES = {
  paper: {
    id: 'paper',
    label: 'Paper',
    bg: '#ffffff',
    chromeBg: '#fafaf9',
    surface: '#f3f2ef',
    text: '#1a1a1a',
    muted: '#6b6b6b',
    border: '#e5e3de',
    accent: '#ff6b35',
    link: '#d94e1f',
    swatchBg: '#ffffff',
    swatchText: '#1a1a1a',
    isDark: false,
  },
  sepia: {
    id: 'sepia',
    label: 'Sepia',
    bg: '#fbf0d9',
    chromeBg: '#f4e6c8',
    surface: '#ede0c4',
    text: '#3c2d1e',
    muted: '#7a634b',
    border: '#dfd0b0',
    accent: '#c85525',
    link: '#b44416',
    swatchBg: '#fbf0d9',
    swatchText: '#3c2d1e',
    isDark: false,
  },
  dusk: {
    id: 'dusk',
    label: 'Dusk',
    bg: '#26272b',
    chromeBg: '#1f2024',
    surface: '#303136',
    text: '#dcdad5',
    muted: '#9a9892',
    border: '#3a3b40',
    accent: '#ff7d4d',
    link: '#ff9870',
    swatchBg: '#26272b',
    swatchText: '#dcdad5',
    isDark: true,
  },
  night: {
    id: 'night',
    label: 'Night',
    bg: '#09090b',
    chromeBg: '#111114',
    surface: '#1b1b20',
    text: '#e4e0d8',
    muted: '#8d8b86',
    border: '#27272d',
    accent: '#ff6b35',
    link: '#ff8c5a',
    swatchBg: '#09090b',
    swatchText: '#e4e0d8',
    isDark: true,
  },
};

export const FONT_FAMILIES = [
  { id: 'serif', label: 'Book Serif', stack: 'Georgia, "Palatino Linotype", Palatino, "Book Antiqua", serif' },
  { id: 'editorial', label: 'Garamond', stack: '"Garamond", "Baskerville", "Times New Roman", serif' },
  { id: 'sans', label: 'Modern Sans', stack: '-apple-system, BlinkMacSystemFont, "Plus Jakarta Sans", "Segoe UI", sans-serif' },
];

export const LINE_SPACINGS = [
  { id: 'compact', label: 'Compact', value: 1.38 },
  { id: 'normal', label: 'Balanced', value: 1.62 },
  { id: 'relaxed', label: 'Relaxed', value: 1.88 },
];

export const MARGIN_OPTIONS = [
  { id: 'narrow', label: 'Narrow', mobilePx: 14, desktopPx: 28 },
  { id: 'medium', label: 'Medium', mobilePx: 24, desktopPx: 56 },
  { id: 'wide', label: 'Wide', mobilePx: 36, desktopPx: 96 },
];

export const DEFAULT_READER_PREFS = {
  themeId: 'sepia',
  fontSize: 108,
  fontFamily: 'serif',
  lineHeight: 1.62,
  margin: 'narrow',
  flow: 'paginated', // 'paginated' | 'scrolled'
};

export function buildEpubThemeRules(theme, prefs) {
  const font = FONT_FAMILIES.find((f) => f.id === prefs.fontFamily) || FONT_FAMILIES[0];
  return {
    'html, body': {
      background: `${theme.bg} !important`,
      color: `${theme.text} !important`,
      '-webkit-text-size-adjust': '100% !important',
      'text-size-adjust': '100% !important',
      'font-family': `${font.stack} !important`,
      'line-height': `${prefs.lineHeight} !important`,
      '-webkit-font-smoothing': 'antialiased',
    },
    'p, div, span, li, blockquote, dt, dd, section, article': {
      color: `${theme.text} !important`,
      'font-family': `${font.stack} !important`,
      'line-height': `${prefs.lineHeight} !important`,
    },
    'h1, h2, h3, h4, h5, h6': {
      color: `${theme.text} !important`,
      'font-family': `${font.stack} !important`,
    },
    'a[href], a[href] *': {
      color: `${theme.link} !important`,
      'text-decoration': 'underline !important',
      'text-underline-offset': '3px !important',
      cursor: 'pointer !important',
      '-webkit-tap-highlight-color': 'rgba(255, 107, 53, 0.25) !important',
    },
    'img, svg, figure': {
      'max-width': '100% !important',
      'min-width': '0 !important',
      height: 'auto !important',
    },
    img: {
      'max-height': '88vh !important',
      width: 'auto !important',
      'object-fit': 'contain !important',
      display: 'block !important',
      margin: '0.5rem auto !important',
    },
    '::selection': {
      background: 'rgba(255, 107, 53, 0.28)',
    },
  };
}
