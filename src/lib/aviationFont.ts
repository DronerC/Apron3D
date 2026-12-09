import * as THREE from 'three';

type Pt = [number, number];

interface GlyphDef {
  width: number;
  contours: Pt[][];
  holes?: Pt[][];
}

function signedArea(pts: Pt[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    area += x1 * y2 - x2 * y1;
  }
  return area * 0.5;
}

function ensureWinding(pts: Pt[], ccw: boolean): Pt[] {
  const area = signedArea(pts);
  if ((ccw && area < 0) || (!ccw && area > 0)) {
    return [...pts].reverse();
  }
  return pts;
}

/**
 * ICAO Annex 14 / DIN-inspired Bold Geometric Aviation Vector Font.
 * Coordinate system: Cap height = 100, baseline = 0, stroke width ≈ 18.
 * Every glyph is strictly non-self-intersecting and manifold-safe for 3D extrusion & 3MF slicing.
 */
const GLYPHS: Record<string, GlyphDef> = {
  '0': {
    width: 76,
    contours: [
      [
        [14, 0], [62, 0], [76, 14], [76, 86], [62, 100], [14, 100], [0, 86], [0, 14],
      ],
    ],
    holes: [
      [
        [18, 22], [23, 18], [53, 18], [58, 22], [58, 78], [53, 82], [23, 82], [18, 78],
      ],
    ],
  },
  '1': {
    width: 56,
    contours: [
      [
        [24, 0], [44, 0], [44, 100], [26, 100], [4, 79], [15, 66], [24, 74],
      ],
    ],
  },
  '2': {
    width: 76,
    contours: [
      [
        [0, 0], [76, 0], [76, 18], [26, 18], [70, 56], [76, 67], [76, 86], [62, 100],
        [14, 100], [0, 86], [0, 71], [18, 71], [18, 78], [23, 82], [53, 82], [58, 78],
        [58, 69], [52, 62], [0, 17],
      ],
    ],
  },
  '3': {
    width: 76,
    contours: [
      [
        [14, 0], [62, 0], [76, 14], [76, 39], [64, 51], [75, 62], [75, 86], [61, 100],
        [14, 100], [0, 86], [0, 73], [18, 73], [18, 78], [23, 82], [52, 82], [57, 78],
        [57, 64], [52, 59], [30, 59], [30, 42], [53, 42], [58, 37], [58, 22], [53, 18],
        [23, 18], [18, 22], [18, 28], [0, 28], [0, 14],
      ],
    ],
  },
  '4': {
    width: 78,
    contours: [
      [
        [46, 0], [64, 0], [64, 24], [78, 24], [78, 42], [64, 42], [64, 100], [44, 100],
        [0, 42], [0, 24], [46, 24],
      ],
    ],
    holes: [
      [
        [20, 42], [46, 42], [46, 76],
      ],
    ],
  },
  '5': {
    width: 76,
    contours: [
      [
        [14, 0], [62, 0], [76, 14], [76, 52], [62, 66], [20, 66], [21, 82], [72, 82],
        [72, 100], [4, 100], [2, 48], [53, 48], [58, 43], [58, 22], [53, 18], [23, 18],
        [18, 22], [18, 29], [0, 29], [0, 14],
      ],
    ],
  },
  '6': {
    width: 76,
    contours: [
      [
        [14, 0], [62, 0], [76, 14], [76, 48], [62, 62], [18, 62], [18, 78], [23, 82],
        [53, 82], [58, 78], [58, 73], [76, 73], [76, 86], [62, 100], [14, 100], [0, 86],
        [0, 14],
      ],
    ],
    holes: [
      [
        [18, 22], [23, 18], [53, 18], [58, 22], [58, 41], [53, 45], [23, 45], [18, 41],
      ],
    ],
  },
  '7': {
    width: 74,
    contours: [
      [
        [16, 0], [36, 0], [74, 83], [74, 100], [0, 100], [0, 82], [53, 82],
      ],
    ],
  },
  '8': {
    width: 76,
    contours: [
      [
        [14, 0], [62, 0], [76, 14], [76, 41], [66, 51], [75, 60], [75, 86], [61, 100],
        [15, 100], [1, 86], [1, 60], [10, 51], [0, 41], [0, 14],
      ],
    ],
    holes: [
      [
        [18, 21], [23, 17], [53, 17], [58, 21], [58, 39], [53, 43], [23, 43], [18, 39],
      ],
      [
        [19, 63], [24, 59], [52, 59], [57, 63], [57, 79], [52, 83], [24, 83], [19, 79],
      ],
    ],
  },
  '9': {
    width: 76,
    contours: [
      [
        [14, 0], [62, 0], [76, 14], [76, 86], [62, 100], [14, 100], [0, 86], [0, 52],
        [14, 38], [58, 38], [58, 22], [53, 18], [23, 18], [18, 22], [18, 27], [0, 27],
        [0, 14],
      ],
    ],
    holes: [
      [
        [18, 59], [23, 55], [53, 55], [58, 59], [58, 78], [53, 82], [23, 82], [18, 78],
      ],
    ],
  },
  A: {
    width: 80,
    contours: [
      [
        [0, 0], [19, 0], [25, 22], [55, 22], [61, 0], [80, 0], [50, 100], [30, 100],
      ],
    ],
    holes: [
      [
        [30, 40], [50, 40], [40, 77],
      ],
    ],
  },
  B: {
    width: 76,
    contours: [
      [
        [0, 0], [61, 0], [76, 15], [76, 40], [65, 51], [74, 60], [74, 86], [60, 100],
        [0, 100],
      ],
    ],
    holes: [
      [
        [18, 18], [52, 18], [58, 24], [58, 37], [52, 43], [18, 43],
      ],
      [
        [18, 60], [51, 60], [56, 65], [56, 77], [51, 82], [18, 82],
      ],
    ],
  },
  C: {
    width: 74,
    contours: [
      [
        [14, 0], [60, 0], [74, 14], [74, 30], [56, 30], [56, 22], [51, 18], [23, 18],
        [18, 22], [18, 78], [23, 82], [51, 82], [56, 78], [56, 70], [74, 70], [74, 86],
        [60, 100], [14, 100], [0, 86], [0, 14],
      ],
    ],
  },
  D: {
    width: 76,
    contours: [
      [
        [0, 0], [58, 0], [76, 18], [76, 82], [58, 100], [0, 100],
      ],
    ],
    holes: [
      [
        [18, 18], [49, 18], [58, 27], [58, 73], [49, 82], [18, 82],
      ],
    ],
  },
  E: {
    width: 68,
    contours: [
      [
        [0, 0], [68, 0], [68, 18], [18, 18], [18, 42], [58, 42], [58, 60], [18, 60],
        [18, 82], [68, 82], [68, 100], [0, 100],
      ],
    ],
  },
  F: {
    width: 66,
    contours: [
      [
        [0, 0], [18, 0], [18, 42], [58, 42], [58, 60], [18, 60], [18, 82], [66, 82],
        [66, 100], [0, 100],
      ],
    ],
  },
  G: {
    width: 76,
    contours: [
      [
        [14, 0], [62, 0], [76, 14], [76, 54], [38, 54], [38, 37], [58, 37], [58, 22],
        [53, 18], [23, 18], [18, 22], [18, 78], [23, 82], [53, 82], [58, 78], [58, 71],
        [76, 71], [76, 86], [62, 100], [14, 100], [0, 86], [0, 14],
      ],
    ],
  },
  H: {
    width: 74,
    contours: [
      [
        [0, 0], [18, 0], [18, 42], [56, 42], [56, 0], [74, 0], [74, 100], [56, 100],
        [56, 60], [18, 60], [18, 100], [0, 100],
      ],
    ],
  },
  I: {
    width: 24,
    contours: [
      [
        [3, 0], [21, 0], [21, 100], [3, 100],
      ],
    ],
  },
  J: {
    width: 68,
    contours: [
      [
        [14, 0], [54, 0], [68, 14], [68, 100], [50, 100], [50, 22], [45, 18], [23, 18],
        [18, 22], [18, 34], [0, 34], [0, 14],
      ],
    ],
  },
  K: {
    width: 76,
    contours: [
      [
        [0, 0], [18, 0], [18, 38], [30, 50], [55, 0], [76, 0], [43, 62], [75, 100],
        [52, 100], [18, 59], [18, 100], [0, 100],
      ],
    ],
  },
  L: {
    width: 64,
    contours: [
      [
        [0, 0], [64, 0], [64, 18], [18, 18], [18, 100], [0, 100],
      ],
    ],
  },
  M: {
    width: 88,
    contours: [
      [
        [0, 0], [18, 0], [18, 66], [38, 26], [50, 26], [70, 66], [70, 0], [88, 0],
        [88, 100], [68, 100], [44, 52], [20, 100], [0, 100],
      ],
    ],
  },
  N: {
    width: 76,
    contours: [
      [
        [0, 0], [18, 0], [18, 66], [58, 0], [76, 0], [76, 100], [58, 100], [58, 34],
        [18, 100], [0, 100],
      ],
    ],
  },
  O: {
    width: 78,
    contours: [
      [
        [15, 0], [63, 0], [78, 15], [78, 85], [63, 100], [15, 100], [0, 85], [0, 15],
      ],
    ],
    holes: [
      [
        [18, 22], [23, 18], [55, 18], [60, 22], [60, 78], [55, 82], [23, 82], [18, 78],
      ],
    ],
  },
  P: {
    width: 74,
    contours: [
      [
        [0, 0], [18, 0], [18, 39], [60, 39], [74, 53], [74, 86], [60, 100], [0, 100],
      ],
    ],
    holes: [
      [
        [18, 57], [51, 57], [56, 62], [56, 77], [51, 82], [18, 82],
      ],
    ],
  },
  Q: {
    width: 80,
    contours: [
      [
        [15, 0], [54, 0], [65, -10], [79, 0], [69, 10], [78, 20], [78, 85], [63, 100],
        [15, 100], [0, 85], [0, 15],
      ],
    ],
    holes: [
      [
        [18, 22], [23, 18], [55, 18], [60, 22], [60, 78], [55, 82], [23, 82], [18, 78],
      ],
    ],
  },
  R: {
    width: 76,
    contours: [
      [
        [0, 0], [18, 0], [18, 41], [38, 41], [56, 0], [76, 0], [56, 43], [74, 56],
        [74, 86], [60, 100], [0, 100],
      ],
    ],
    holes: [
      [
        [18, 58], [51, 58], [56, 63], [56, 77], [51, 82], [18, 82],
      ],
    ],
  },
  S: {
    width: 76,
    contours: [
      [
        [14, 0], [62, 0], [76, 14], [76, 44], [62, 58], [23, 58], [18, 63], [18, 78],
        [23, 82], [53, 82], [58, 78], [58, 71], [76, 71], [76, 86], [62, 100], [14, 100],
        [0, 86], [0, 56], [14, 42], [53, 42], [58, 37], [58, 22], [53, 18], [23, 18],
        [18, 22], [18, 29], [0, 29], [0, 14],
      ],
    ],
  },
  T: {
    width: 72,
    contours: [
      [
        [27, 0], [45, 0], [45, 82], [72, 82], [72, 100], [0, 100], [0, 82], [27, 82],
      ],
    ],
  },
  U: {
    width: 76,
    contours: [
      [
        [14, 0], [62, 0], [76, 14], [76, 100], [58, 100], [58, 22], [53, 18], [23, 18],
        [18, 22], [18, 100], [0, 100], [0, 14],
      ],
    ],
  },
  V: {
    width: 78,
    contours: [
      [
        [29, 0], [49, 0], [78, 100], [58, 100], [39, 26], [20, 100], [0, 100],
      ],
    ],
  },
  W: {
    width: 96,
    contours: [
      [
        [18, 0], [36, 0], [48, 52], [60, 0], [78, 0], [96, 100], [77, 100], [67, 34],
        [56, 84], [40, 84], [29, 34], [19, 100], [0, 100],
      ],
    ],
  },
  X: {
    width: 76,
    contours: [
      [
        [0, 0], [21, 0], [38, 34], [55, 0], [76, 0], [49, 50], [75, 100], [54, 100],
        [38, 67], [22, 100], [1, 100], [27, 50],
      ],
    ],
  },
  Y: {
    width: 76,
    contours: [
      [
        [29, 0], [47, 0], [47, 44], [76, 100], [55, 100], [38, 63], [21, 100], [0, 100],
        [29, 44],
      ],
    ],
  },
  Z: {
    width: 74,
    contours: [
      [
        [0, 0], [74, 0], [74, 18], [24, 18], [74, 83], [74, 100], [0, 100], [0, 82],
        [50, 82], [0, 17],
      ],
    ],
  },
  '°': {
    width: 42,
    contours: [
      [
        [10, 62], [32, 62], [42, 72], [42, 90], [32, 100], [10, 100], [0, 90], [0, 72],
      ],
    ],
    holes: [
      [
        [13, 73], [29, 73], [29, 89], [13, 89],
      ],
    ],
  },
  "'": {
    width: 22,
    contours: [
      [
        [4, 66], [16, 66], [20, 100], [2, 100],
      ],
    ],
  },
  '"': {
    width: 42,
    contours: [
      [
        [3, 66], [15, 66], [18, 100], [1, 100],
      ],
      [
        [24, 66], [36, 66], [40, 100], [22, 100],
      ],
    ],
  },
  '.': {
    width: 24,
    contours: [
      [
        [3, 0], [21, 0], [21, 18], [3, 18],
      ],
    ],
  },
  ',': {
    width: 24,
    contours: [
      [
        [2, -12], [15, -12], [22, 18], [4, 18], [4, 0], [8, 0],
      ],
    ],
  },
  '-': {
    width: 52,
    contours: [
      [
        [4, 41], [48, 41], [48, 59], [4, 59],
      ],
    ],
  },
  '/': {
    width: 54,
    contours: [
      [
        [2, 0], [20, 0], [52, 100], [34, 100],
      ],
    ],
  },
  ':': {
    width: 24,
    contours: [
      [
        [3, 12], [21, 12], [21, 30], [3, 30],
      ],
      [
        [3, 62], [21, 62], [21, 80], [3, 80],
      ],
    ],
  },
  '+': {
    width: 64,
    contours: [
      [
        [23, 18], [41, 18], [41, 41], [62, 41], [62, 59], [41, 59], [41, 82],
        [23, 82], [23, 59], [2, 59], [2, 41], [23, 41],
      ],
    ],
  },
  ' ': {
    width: 34,
    contours: [],
  },
};

export interface TextShapeResult {
  shapes: THREE.Shape[];
  /** Inner island polygons (the holes inside letters like 0, 8, A, O), needed for exact flush inlay boolean partitioning */
  islands: THREE.Shape[];
  totalWidth: number;
}

const DEFAULT_TRACKING = 14;

export function measureAviationText(
  text: string,
  capHeightMm: number,
  trackingRatio = DEFAULT_TRACKING / 100
): number {
  const upper = text.toUpperCase();
  const scale = capHeightMm / 100;
  let width = 0;
  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i];
    const glyph = GLYPHS[ch] ?? GLYPHS[' '];
    width += glyph.width * scale;
    if (i < upper.length - 1) {
      width += capHeightMm * trackingRatio;
    }
  }
  return width;
}

function pointsToShape(pts: Pt[], offsetX: number, offsetY: number, scale: number): THREE.Shape {
  const ordered = ensureWinding(pts, true);
  const shape = new THREE.Shape();
  ordered.forEach(([x, y], idx) => {
    const px = offsetX + x * scale;
    const py = offsetY + y * scale;
    if (idx === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  });
  shape.closePath();
  return shape;
}

function pointsToHolePath(pts: Pt[], offsetX: number, offsetY: number, scale: number): THREE.Path {
  const ordered = ensureWinding(pts, false);
  const path = new THREE.Path();
  ordered.forEach(([x, y], idx) => {
    const px = offsetX + x * scale;
    const py = offsetY + y * scale;
    if (idx === 0) path.moveTo(px, py);
    else path.lineTo(px, py);
  });
  path.closePath();
  return path;
}

/**
 * Generates watertight THREE.Shape vector contours for a line of aviation text.
 * Supports left, center, or right horizontal alignment and automatic max-width fitting.
 */
export function createAviationTextShapes(
  text: string,
  x: number,
  y: number,
  capHeightMm: number,
  options?: {
    align?: 'left' | 'center' | 'right';
    maxWidthMm?: number;
    trackingRatio?: number;
  }
): TextShapeResult {
  const upper = text.toUpperCase();
  const align = options?.align ?? 'left';
  const trackingRatio = options?.trackingRatio ?? DEFAULT_TRACKING / 100;

  let effectiveHeight = capHeightMm;
  let measured = measureAviationText(upper, effectiveHeight, trackingRatio);
  if (options?.maxWidthMm && measured > options.maxWidthMm && measured > 0) {
    const shrink = options.maxWidthMm / measured;
    effectiveHeight *= shrink;
    measured *= shrink;
  }

  const scale = effectiveHeight / 100;
  // Vertically keep centered around original capHeight if shrunk
  const yBaseline = y + (capHeightMm - effectiveHeight) * 0.5;

  let cursorX = x;
  if (align === 'center') cursorX = x - measured * 0.5;
  else if (align === 'right') cursorX = x - measured;

  const shapes: THREE.Shape[] = [];
  const islands: THREE.Shape[] = [];

  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i];
    const glyph = GLYPHS[ch] ?? GLYPHS[' '];

    if (glyph.contours.length > 0) {
      glyph.contours.forEach((contour, cIdx) => {
        const shape = pointsToShape(contour, cursorX, yBaseline, scale);
        if (cIdx === 0 && glyph.holes && glyph.holes.length > 0) {
          glyph.holes.forEach((holePts) => {
            shape.holes.push(pointsToHolePath(holePts, cursorX, yBaseline, scale));
            islands.push(pointsToShape(holePts, cursorX, yBaseline, scale));
          });
        }
        shapes.push(shape);
      });
    }

    cursorX += glyph.width * scale + effectiveHeight * trackingRatio;
  }

  return { shapes, islands, totalWidth: measured };
}

/**
 * Creates a crisp ICAO directional arrow pointing along `headingDeg` (0° = North/+Y, 90° = East/+X)
 * centered at (cx, cy) with overall diameter `sizeMm`.
 */
export function createHeadingArrowShape(
  cx: number,
  cy: number,
  sizeMm: number,
  headingDeg: number
): THREE.Shape {
  // Base arrow pointing UP (+Y) in normalized [-0.5, 0.5] coordinates
  const raw: Pt[] = [
    [0, 0.5],
    [0.36, 0.04],
    [0.14, 0.04],
    [0.14, -0.46],
    [-0.14, -0.46],
    [-0.14, 0.04],
    [-0.36, 0.04],
  ];

  // Aviation compass: clockwise from North (+Y)
  const rad = (-headingDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rotated: Pt[] = raw.map(([px, py]) => {
    const rx = (px * cos - py * sin) * sizeMm + cx;
    const ry = (px * sin + py * cos) * sizeMm + cy;
    return [rx, ry];
  });

  const ordered = ensureWinding(rotated, true);
  const shape = new THREE.Shape();
  ordered.forEach(([px, py], idx) => {
    if (idx === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  });
  shape.closePath();
  return shape;
}

/**
 * Creates a clean top-down commercial aircraft silhouette pointing along `headingDeg`
 * centered at (cx, cy) with overall length `sizeMm`.
 */
export function createAircraftShape(
  cx: number,
  cy: number,
  sizeMm: number,
  headingDeg: number
): THREE.Shape {
  // Symmetric nose-up (+Y) commercial jet silhouette, strictly simple polygon
  const raw: Pt[] = [
    [0, 0.5],
    [0.075, 0.36],
    [0.085, 0.14],
    [0.48, -0.06],
    [0.48, -0.17],
    [0.085, -0.05],
    [0.07, -0.32],
    [0.23, -0.44],
    [0.23, -0.5],
    [0.04, -0.44],
    [0, -0.48],
    [-0.04, -0.44],
    [-0.23, -0.5],
    [-0.23, -0.44],
    [-0.07, -0.32],
    [-0.085, -0.05],
    [-0.48, -0.17],
    [-0.48, -0.06],
    [-0.085, 0.14],
    [-0.075, 0.36],
  ];

  const rad = (-headingDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rotated: Pt[] = raw.map(([px, py]) => [
    (px * cos - py * sin) * sizeMm + cx,
    (px * sin + py * cos) * sizeMm + cy,
  ]);

  const ordered = ensureWinding(rotated, true);
  const shape = new THREE.Shape();
  ordered.forEach(([px, py], idx) => {
    if (idx === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  });
  shape.closePath();
  return shape;
}

/**
 * Creates a rounded rectangle THREE.Shape centered at (cx, cy).
 */
export function createRoundedRectShape(
  cx: number,
  cy: number,
  width: number,
  height: number,
  radius: number
): THREE.Shape {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.max(0, Math.min(radius, hw - 0.5, hh - 0.5));
  const x0 = cx - hw;
  const x1 = cx + hw;
  const y0 = cy - hh;
  const y1 = cy + hh;

  const shape = new THREE.Shape();
  if (r <= 0.05) {
    shape.moveTo(x0, y0);
    shape.lineTo(x1, y0);
    shape.lineTo(x1, y1);
    shape.lineTo(x0, y1);
    shape.closePath();
    return shape;
  }

  shape.moveTo(x0 + r, y0);
  shape.lineTo(x1 - r, y0);
  shape.quadraticCurveTo(x1, y0, x1, y0 + r);
  shape.lineTo(x1, y1 - r);
  shape.quadraticCurveTo(x1, y1, x1 - r, y1);
  shape.lineTo(x0 + r, y1);
  shape.quadraticCurveTo(x0, y1, x0, y1 - r);
  shape.lineTo(x0, y0 + r);
  shape.quadraticCurveTo(x0, y0, x0 + r, y0);
  shape.closePath();
  return shape;
}

export function createRoundedRectHolePath(
  cx: number,
  cy: number,
  width: number,
  height: number,
  radius: number
): THREE.Path {
  const shape = createRoundedRectShape(cx, cy, width, height, radius);
  const pts = shape.getPoints(16).reverse();
  const path = new THREE.Path();
  pts.forEach((p, idx) => {
    if (idx === 0) path.moveTo(p.x, p.y);
    else path.lineTo(p.x, p.y);
  });
  path.closePath();
  return path;
}

export function createCircleHolePath(cx: number, cy: number, radius: number, segments = 24): THREE.Path {
  const path = new THREE.Path();
  for (let i = 0; i < segments; i++) {
    // Clockwise for hole
    const a = (-i / segments) * Math.PI * 2;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  path.closePath();
  return path;
}

/**
 * Converts a THREE.Shape (including its holes) to an SVG path data string,
 * flipping Y to SVG coordinates (where +Y points downward).
 */
export function shapeToSvgPath(shape: THREE.Shape, heightRef = 0): string {
  const toSvg = (pts: THREE.Vector2[]) => {
    if (pts.length === 0) return '';
    return (
      pts
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${(heightRef - p.y).toFixed(2)}`)
        .join(' ') + ' Z'
    );
  };

  let d = toSvg(shape.getPoints(10));
  if (shape.holes && shape.holes.length > 0) {
    for (const hole of shape.holes) {
      d += ' ' + toSvg(hole.getPoints(10));
    }
  }
  return d;
}
