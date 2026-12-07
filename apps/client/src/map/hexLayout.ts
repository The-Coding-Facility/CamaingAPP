const SQRT3 = Math.sqrt(3);

/** Centre of a pointy-top hex in pixels. */
export function hexToPixel(q: number, r: number, size: number): { x: number; y: number } {
  return { x: size * SQRT3 * (q + r / 2), y: size * 1.5 * r };
}

/** SVG polygon points of a pointy-top hex centred on 0,0. */
export function hexCorners(size: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 30);
    return `${+(size * Math.cos(a)).toFixed(3)},${+(size * Math.sin(a)).toFixed(3)}`;
  }).join(" ");
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Pixel bounds around all hexes. */
export function hexBounds(hexes: { q: number; r: number }[], size: number): Bounds {
  const w = (SQRT3 / 2) * size;
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const h of hexes) {
    const { x, y } = hexToPixel(h.q, h.r, size);
    b.minX = Math.min(b.minX, x - w);
    b.maxX = Math.max(b.maxX, x + w);
    b.minY = Math.min(b.minY, y - size);
    b.maxY = Math.max(b.maxY, y + size);
  }
  if (!hexes.length) return { minX: -size, minY: -size, maxX: size, maxY: size };
  return b;
}
