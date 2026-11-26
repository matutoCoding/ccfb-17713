import { MINERAL_MAP } from './minerals';
import { mulberry32, pickWeighted, randRange } from '../lib/rng';
import type { Grain, ThinSection } from '../types';

export const SECTION_WIDTH_MM = 8;
export const SECTION_HEIGHT_MM = 4.5;

type Point = [number, number];

function cleanPolygon(poly: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of poly) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-7) out.push(p);
  }
  if (out.length > 1) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-7) out.pop();
  }
  return out;
}

/** 保留 2*(p·b) - (|j|²-|i|²) <= 0 的一侧，即 i 的 Voronoi 半平面。 */
function clipByBisector(poly: Point[], ai: Point, aj: Point): Point[] {
  const bx = aj[0] - ai[0];
  const by = aj[1] - ai[1];
  const c = aj[0] * aj[0] + aj[1] * aj[1] - ai[0] * ai[0] - ai[1] * ai[1];
  const f = (p: Point) => 2 * (p[0] * bx + p[1] * by) - c;
  const result: Point[] = [];
  for (let i = 0; i < poly.length; i++) {
    const s = poly[i];
    const e = poly[(i + 1) % poly.length];
    const fs = f(s);
    const fe = f(e);
    const sIn = fs <= 1e-9;
    const eIn = fe <= 1e-9;
    if (eIn) {
      if (!sIn) {
        const t = fs / (fs - fe);
        result.push([s[0] + (e[0] - s[0]) * t, s[1] + (e[1] - s[1]) * t]);
      }
      result.push(e);
    } else if (sIn) {
      const t = fs / (fs - fe);
      result.push([s[0] + (e[0] - s[0]) * t, s[1] + (e[1] - s[1]) * t]);
    }
  }
  return cleanPolygon(result);
}

function voronoiCells(width: number, height: number, targetCount: number, seed: number): Array<{ site: Point; polygon: Point[] }> {
  const rng = mulberry32(seed);
  const cols = Math.max(4, Math.ceil(Math.sqrt((targetCount * width) / height)));
  const rows = Math.max(3, Math.ceil(targetCount / cols));
  const cw = width / cols;
  const ch = height / rows;
  const sites: Point[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const jx = (rng() - 0.5) * cw * 0.72;
      const jy = (rng() - 0.5) * ch * 0.72;
      sites.push([
        Math.min(width - 0.02, Math.max(0.02, (c + 0.5) * cw + jx)),
        Math.min(height - 0.02, Math.max(0.02, (r + 0.5) * ch + jy))
      ]);
    }
  }

  return sites.map((site, i) => {
    let polygon: Point[] = [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height]
    ];
    for (let j = 0; j < sites.length; j++) {
      if (i === j) continue;
      polygon = clipByBisector(polygon, site, sites[j]);
      if (polygon.length < 3) break;
    }
    return { site, polygon };
  }).filter((cell) => cell.polygon.length >= 3);
}

export function polygonCentroid(poly: Point[]): Point {
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % poly.length];
    const cross = x0 * y1 - x1 * y0;
    area2 += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  if (Math.abs(area2) < 1e-8) {
    const sx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
    const sy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    return [sx, sy];
  }
  return [cx / (3 * area2), cy / (3 * area2)];
}

export function pointInPolygon(x: number, y: number, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function cleavagePatternFor(mineralId: string): Grain['cleavagePattern'] {
  switch (mineralId) {
    case 'biotite':
    case 'muscovite':
      return 'one';
    case 'hornblende':
      return 'amphibole';
    case 'augite':
      return 'pyroxene';
    case 'calcite':
      return 'rhombohedral';
    default:
      return 'none';
  }
}

function makeGrain(
  numericId: number,
  mineralId: string,
  polygon: Point[],
  rng: () => number,
  options: Partial<Grain> = {}
): Grain {
  const mineral = MINERAL_MAP.get(mineralId)!;
  const center = polygonCentroid(polygon);
  const radius = Math.max(...polygon.map((p) => Math.hypot(p[0] - center[0], p[1] - center[1])));
  const orientationDeg = randRange(rng, 0, 180);
  const uniformAxisTheta = (Math.acos(rng()) * 180) / Math.PI;
  let twin: Grain['twin'] = { mode: 'none', widthMm: 0.06, angleDeg: 0 };
  if (mineralId === 'plagioclase') {
    twin = { mode: 'polysynthetic', widthMm: randRange(rng, 0.045, 0.085), angleDeg: randRange(rng, 5, 11) };
  } else if (mineralId === 'kfeldspar') {
    twin = { mode: 'simple', widthMm: 0, angleDeg: randRange(rng, 14, 23) };
  } else if (mineralId === 'calcite' && rng() > 0.35) {
    twin = { mode: 'polysynthetic', widthMm: randRange(rng, 0.07, 0.14), angleDeg: randRange(rng, 6, 13) };
  } else if (mineralId === 'augite' && rng() > 0.72) {
    twin = { mode: 'simple', widthMm: 0, angleDeg: randRange(rng, 10, 18) };
  }

  const extMax = mineral.extinctionAngleDeg;
  const extinctionAngleDeg =
    mineral.extinction === '平行消光' || mineral.extinction === '对称消光'
      ? randRange(rng, 0, 3)
      : extMax * randRange(rng, 0.45, 1.08);

  return {
    id: `grain-${numericId}`,
    numericId,
    mineralId,
    polygon,
    center,
    radius,
    orientationDeg,
    opticAxisThetaDeg: uniformAxisTheta,
    opticAxisPhiDeg: randRange(rng, 0, 360),
    extinctionAngleDeg,
    cleavagePattern: cleavagePatternFor(mineralId),
    cleavageSpacingMm: randRange(rng, 0.045, 0.095),
    twin,
    transparency: mineralId === 'magnetite' ? 0.055 : randRange(rng, 0.9, 0.995),
    seed: rng() * 1000,
    ...options
  };
}

function ensureMineral(grains: Grain[], mineralId: string, count: number, rng: () => number): void {
  let existing = grains.filter((g) => g.mineralId === mineralId);
  let guard = 0;
  while (existing.length < count && guard < 100) {
    guard++;
    const candidates = grains.filter((g) => g.mineralId !== mineralId && !g.diagnostic);
    if (!candidates.length) break;
    const grain = candidates[Math.floor(rng() * candidates.length)];
    const idx = grains.findIndex((g) => g.numericId === grain.numericId);
    grains[idx] = makeGrain(grain.numericId, mineralId, grain.polygon, rng, {
      center: grain.center,
      radius: grain.radius
    });
    existing = grains.filter((g) => g.mineralId === mineralId);
  }
}

function markDiagnostic(grains: Grain[], mineralId: string, count: number): void {
  const matches = grains.filter((g) => g.mineralId === mineralId);
  matches.slice(0, count).forEach((g, i) => {
    g.diagnostic = true;
    g.opticAxisThetaDeg = 90 - i * 1.5;
    if (i === 0) g.opticAxisThetaDeg = 90;
  });
}

function rotatedRectPolygon(cx: number, cy: number, length: number, width: number, angleDeg: number): Point[] {
  const a = (angleDeg * Math.PI) / 180;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const local: Point[] = [
    [-length / 2, -width * 0.32],
    [-length * 0.42, -width / 2],
    [length * 0.42, -width / 2],
    [length / 2, -width * 0.18],
    [length / 2, width * 0.18],
    [length * 0.42, width / 2],
    [-length * 0.42, width / 2],
    [-length / 2, width * 0.32]
  ];
  return local.map(([x, y]) => [cx + x * ca - y * sa, cy + x * sa + y * ca]);
}

function addBasaltPhenocrysts(grains: Grain[], seed: number): Grain[] {
  const rng = mulberry32(seed ^ 0x9e3779b9);
  let nextId = Math.max(...grains.map((g) => g.numericId)) + 1;
  const added: Grain[] = [];
  const specs: Array<[string, number, number, number]> = [
    ['plagioclase', 10, 0.85, 1.55],
    ['augite', 5, 0.45, 0.85],
    ['olivine', 4, 0.35, 0.7]
  ];
  for (const [mineralId, count, minSize, maxSize] of specs) {
    for (let i = 0; i < count; i++) {
      const length = randRange(rng, minSize, maxSize);
      const width = mineralId === 'plagioclase' ? randRange(rng, 0.1, 0.2) : length * randRange(rng, 0.65, 0.95);
      const cx = randRange(rng, 0.6, SECTION_WIDTH_MM - 0.6);
      const cy = randRange(rng, 0.45, SECTION_HEIGHT_MM - 0.45);
      const angle = randRange(rng, 0, 180);
      const poly = rotatedRectPolygon(cx, cy, length, width, angle);
      const grain = makeGrain(nextId++, mineralId, poly, rng, { orientationDeg: angle });
      if (i === 0) {
        grain.diagnostic = true;
        grain.opticAxisThetaDeg = 90;
      }
      added.push(grain);
    }
  }
  return [...grains, ...added];
}

interface SectionSpec {
  id: string;
  seed: number;
  rockTypeId: ThinSection['rockTypeId'];
  rockName: string;
  name: string;
  description: string;
  grainTarget: number;
  weights: Array<[string, number]>;
  ensure: Array<[string, number]>;
  diagnostic: string[];
  phenocrysts?: boolean;
}

function generateVoronoiSection(spec: SectionSpec): ThinSection {
  const rng = mulberry32(spec.seed);
  const cells = voronoiCells(SECTION_WIDTH_MM, SECTION_HEIGHT_MM, spec.grainTarget, spec.seed);
  let grains = cells.map((cell, i) => {
    const mineralId = pickWeighted(rng, spec.weights);
    return makeGrain(i + 1, mineralId, cell.polygon, rng);
  });

  for (const [mineralId, count] of spec.ensure) ensureMineral(grains, mineralId, count, rng);
  if (spec.phenocrysts) grains = addBasaltPhenocrysts(grains, spec.seed + 777);

  // 重新编号，保证后加入的斑晶也有连续 id。
  grains.forEach((g, i) => {
    g.numericId = i + 1;
    g.id = `grain-${g.numericId}`;
  });

  for (const mineralId of spec.diagnostic) markDiagnostic(grains, mineralId, 3);

  return {
    id: spec.id,
    rockTypeId: spec.rockTypeId,
    rockName: spec.rockName,
    name: spec.name,
    description: spec.description,
    thicknessMm: 0.03,
    widthMm: SECTION_WIDTH_MM,
    heightMm: SECTION_HEIGHT_MM,
    objectiveMagnification: spec.rockTypeId === 'basalt' ? 10 : 4,
    grains,
    generatedAt: Date.now(),
    seed: spec.seed
  };
}

function generateCalibrationSection(): ThinSection {
  const rng = mulberry32(20261127);
  const mid = SECTION_WIDTH_MM / 2;
  const quartzPoly: Point[] = [
    [0, 0],
    [mid, 0],
    [mid, SECTION_HEIGHT_MM],
    [0, SECTION_HEIGHT_MM]
  ];
  const calcitePoly: Point[] = [
    [mid, 0],
    [SECTION_WIDTH_MM, 0],
    [SECTION_WIDTH_MM, SECTION_HEIGHT_MM],
    [mid, SECTION_HEIGHT_MM]
  ];
  const quartz = makeGrain(1, 'quartz', quartzPoly, rng, {
    orientationDeg: 0,
    opticAxisThetaDeg: 90,
    extinctionAngleDeg: 0,
    diagnostic: true,
    twin: { mode: 'none', widthMm: 0, angleDeg: 0 }
  });
  const calcite = makeGrain(2, 'calcite', calcitePoly, rng, {
    orientationDeg: 0,
    opticAxisThetaDeg: 90,
    extinctionAngleDeg: 0,
    diagnostic: true,
    twin: { mode: 'none', widthMm: 0, angleDeg: 0 }
  });
  return {
    id: 'calibration-standard',
    rockTypeId: 'calibration',
    rockName: '光学标定',
    name: '标准光程差标定片',
    description: '左：石英，R≈270 nm，一级灰白；右：方解石，R≈5160 nm，高级白。载入后请转至 45°。',
    thicknessMm: 0.03,
    widthMm: SECTION_WIDTH_MM,
    heightMm: SECTION_HEIGHT_MM,
    objectiveMagnification: 10,
    grains: [quartz, calcite],
    generatedAt: Date.now(),
    seed: 20261127
  };
}

const SECTION_SPECS: SectionSpec[] = [
  {
    id: 'granite-z1',
    seed: 11017,
    rockTypeId: 'granite',
    rockName: '花岗岩',
    name: '中粒黑云母花岗岩',
    description: '石英、钾长石、斜长石与黑云母共生，适合观察波状消光、卡式双晶和聚片双晶。',
    grainTarget: 118,
    weights: [
      ['quartz', 0.29],
      ['kfeldspar', 0.27],
      ['plagioclase', 0.24],
      ['biotite', 0.12],
      ['muscovite', 0.04],
      ['magnetite', 0.04]
    ],
    ensure: [
      ['quartz', 12],
      ['kfeldspar', 8],
      ['plagioclase', 10],
      ['biotite', 6]
    ],
    diagnostic: ['quartz', 'kfeldspar', 'plagioclase', 'biotite', 'muscovite']
  },
  {
    id: 'granite-z2',
    seed: 11039,
    rockTypeId: 'granite',
    rockName: '花岗岩',
    name: '细粒二云母花岗岩',
    description: '细粒花岗结构，黑云母与白云母均可见，适合对比强吸收和鲜艳二级干涉色。',
    grainTarget: 165,
    weights: [
      ['quartz', 0.32],
      ['kfeldspar', 0.24],
      ['plagioclase', 0.25],
      ['biotite', 0.09],
      ['muscovite', 0.08],
      ['magnetite', 0.02]
    ],
    ensure: [
      ['quartz', 14],
      ['plagioclase', 10],
      ['biotite', 5],
      ['muscovite', 5]
    ],
    diagnostic: ['quartz', 'plagioclase', 'muscovite', 'biotite']
  },
  {
    id: 'basalt-b1',
    seed: 22021,
    rockTypeId: 'basalt',
    rockName: '玄武岩',
    name: '斑状玄武岩',
    description: '斜长石、辉石和橄榄石斑晶分布于细密基质中，可见长柱状斜长石和高突起辉石。',
    grainTarget: 245,
    weights: [
      ['plagioclase', 0.46],
      ['augite', 0.34],
      ['olivine', 0.12],
      ['magnetite', 0.08]
    ],
    ensure: [
      ['plagioclase', 24],
      ['augite', 16],
      ['olivine', 8],
      ['magnetite', 10]
    ],
    diagnostic: ['plagioclase', 'augite', 'olivine'],
    phenocrysts: true
  },
  {
    id: 'basalt-b2',
    seed: 22067,
    rockTypeId: 'basalt',
    rockName: '玄武岩',
    name: '致密块状玄武岩',
    description: '基质粒度更细，辉石和磁铁矿含量较高，适合观察斜消光、全消光与正交偏光。',
    grainTarget: 310,
    weights: [
      ['plagioclase', 0.42],
      ['augite', 0.38],
      ['olivine', 0.09],
      ['magnetite', 0.11]
    ],
    ensure: [
      ['plagioclase', 28],
      ['augite', 22],
      ['magnetite', 16]
    ],
    diagnostic: ['augite', 'plagioclase', 'olivine'],
    phenocrysts: true
  },
  {
    id: 'marble-m1',
    seed: 33011,
    rockTypeId: 'marble',
    rockName: '大理岩',
    name: '粗粒方解石大理岩',
    description: '方解石镶嵌变晶结构，高级白干涉色和菱面体解理、聚片双晶明显。',
    grainTarget: 82,
    weights: [
      ['calcite', 0.94],
      ['muscovite', 0.03],
      ['quartz', 0.03]
    ],
    ensure: [
      ['calcite', 35],
      ['muscovite', 3],
      ['quartz', 3]
    ],
    diagnostic: ['calcite', 'muscovite']
  },
  {
    id: 'marble-m2',
    seed: 33053,
    rockTypeId: 'marble',
    rockName: '大理岩',
    name: '细粒含石英大理岩',
    description: '细粒变晶镶嵌结构，方解石高级白中散布低干涉色石英颗粒。',
    grainTarget: 145,
    weights: [
      ['calcite', 0.88],
      ['quartz', 0.08],
      ['muscovite', 0.04]
    ],
    ensure: [
      ['calcite', 50],
      ['quartz', 8],
      ['muscovite', 4]
    ],
    diagnostic: ['calcite', 'quartz']
  }
];

let cache: ThinSection[] | null = null;

export function generateAllSections(): ThinSection[] {
  if (cache) return cache;
  cache = [generateCalibrationSection(), ...SECTION_SPECS.map(generateVoronoiSection)];
  return cache;
}

export function getSectionById(id: string): ThinSection | undefined {
  return generateAllSections().find((s) => s.id === id);
}

export function findGrainAt(section: ThinSection, x: number, y: number): Grain | undefined {
  for (let i = section.grains.length - 1; i >= 0; i--) {
    const grain = section.grains[i];
    if (pointInPolygon(x, y, grain.polygon)) return grain;
  }
  return undefined;
}
