import { MINERAL_MAP } from '../data/minerals';
import type { Grain, ThinSection } from '../types';

export const VERTEX_FLOATS = 32;
export const VERTEX_STRIDE = VERTEX_FLOATS * 4;

function srgbByteToLinear(value: number): number {
  const c = Math.min(1, Math.max(0, value));
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function opticKind(kind: string): number {
  if (kind === 'uniaxial') return 1;
  if (kind === 'biaxial') return 2;
  return 0;
}

function cleavagePatternId(pattern: Grain['cleavagePattern']): number {
  switch (pattern) {
    case 'one':
      return 1;
    case 'amphibole':
      return 2;
    case 'pyroxene':
      return 3;
    case 'rhombohedral':
      return 4;
    default:
      return 0;
  }
}

function twinModeId(mode: Grain['twin']['mode']): number {
  return mode === 'polysynthetic' ? 1 : mode === 'simple' ? 2 : 0;
}

function pushGrainVertex(data: number[], grain: Grain, x: number, y: number): void {
  const mineral = MINERAL_MAP.get(grain.mineralId);
  if (!mineral) throw new Error(`Unknown mineral ${grain.mineralId}`);
  const indices = mineral.refractiveIndices;
  const nBase =
    mineral.opticClass === 'uniaxial'
      ? indices[0]
      : mineral.opticClass === 'biaxial'
        ? indices[1] ?? indices[0]
        : indices[0];
  const sign = mineral.opticSign === 'positive' ? 1 : mineral.opticSign === 'negative' ? -1 : 0;
  const absA = mineral.absorption.x.map(srgbByteToLinear);
  const absB = mineral.absorption.y.map(srgbByteToLinear);
  const maxN = Math.max(...indices);
  const relief = Math.abs(maxN - 1.54);
  // lengthFast=true 时，orientation+extinction 方向是快光，慢光在垂直方向。
  const slowAlongReference = mineral.lengthFast ? 0 : 1;

  data.push(
    x,
    y, // 0-1 position
    grain.numericId, // 2
    grain.center[0],
    grain.center[1], // 3-4
    grain.orientationDeg,
    grain.opticAxisThetaDeg,
    grain.opticAxisPhiDeg,
    grain.extinctionAngleDeg, // 5-8
    mineral.birefringence,
    nBase,
    opticKind(mineral.opticClass),
    sign, // 9-12
    mineral.twoVDeg ?? 0, // 13
    absA[0],
    absA[1],
    absA[2], // 14-16
    absB[0],
    absB[1],
    absB[2], // 17-19
    twinModeId(grain.twin.mode),
    grain.twin.widthMm,
    grain.twin.angleDeg, // 20-22
    cleavagePatternId(grain.cleavagePattern),
    grain.cleavageSpacingMm, // 23-24
    grain.transparency,
    relief,
    grain.seed,
    slowAlongReference, // 25-28
    0,
    0,
    0 // 29-31 padding
  );
}

export interface SectionGeometry {
  vertices: Float32Array;
  vertexCount: number;
  lines: Float32Array;
  lineVertexCount: number;
}

export function buildSectionGeometry(section: ThinSection): SectionGeometry {
  const vertices: number[] = [];
  const lines: number[] = [];

  for (const grain of section.grains) {
    const poly = grain.polygon;
    if (poly.length < 3) continue;
    for (let i = 1; i < poly.length - 1; i++) {
      const tri: Array<[number, number]> = [poly[0], poly[i], poly[i + 1]];
      for (const [x, y] of tri) pushGrainVertex(vertices, grain, x, y);
    }
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      lines.push(a[0], a[1], b[0], b[1]);
    }
  }

  return {
    vertices: new Float32Array(vertices),
    vertexCount: vertices.length / VERTEX_FLOATS,
    lines: new Float32Array(lines),
    lineVertexCount: lines.length / 2
  };
}
