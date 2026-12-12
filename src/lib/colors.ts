const NAMED_COLORS: Record<string, string> = {
  // Autumn
  rust: '#a44a32',
  mustard: '#d4a03c',
  olive: '#6b7042',
  'burnt orange': '#c45b28',
  camel: '#c19a6b',
  chestnut: '#6e473b',
  // Spring
  'blush pink': '#e8b4bc',
  peach: '#f2b8a0',
  mint: '#a8d5ba',
  'butter yellow': '#f3df99',
  'sky blue': '#98c1d9',
  'soft coral': '#e58a7b',
  // Deep Winter
  'midnight navy': '#1d2b44',
  burgundy: '#6e2630',
  emerald: '#1f5e4b',
  charcoal: '#3a3b3c',
  black: '#1c1917',
  'icy white': '#f4f6f8',
  // Supporting neutrals
  cream: '#efe6d8',
  ivory: '#f7f3e8',
  white: '#ffffff',
  sand: '#e4d8c9',
  beige: '#d8c7b0',
  taupe: '#b9a58f',
  mocha: '#6b523f',
  espresso: '#3b2a20',
};

/**
 * Resolves a human-readable garment color name into a visible CSS swatch color.
 */
export function getSwatchColor(colorName: string): string {
  const key = colorName.trim().toLowerCase();
  if (NAMED_COLORS[key]) return NAMED_COLORS[key];
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(key)) return key;
  for (const [token, hex] of Object.entries(NAMED_COLORS)) {
    if (key.includes(token)) return hex;
  }
  return '#b9a58f';
}
