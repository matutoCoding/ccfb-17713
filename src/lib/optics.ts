import { MINERAL_MAP } from '../data/minerals';
import { degToRad } from './rng';
import type { Grain } from '../types';

export function effectiveBirefringence(grain: Grain): number {
  const mineral = MINERAL_MAP.get(grain.mineralId);
  if (!mineral || mineral.opticClass === 'isotropic') return 0;
  const theta = degToRad(grain.opticAxisThetaDeg);
  const biref = mineral.birefringence;
  if (mineral.opticClass === 'uniaxial') {
    const nO = mineral.refractiveIndices[0];
    const sign = mineral.opticSign === 'positive' ? 1 : -1;
    const nE = nO + sign * biref;
    const ct = Math.cos(theta);
    const st = Math.sin(theta);
    const nEff = 1 / Math.sqrt(ct * ct / (nO * nO) + st * st / (nE * nE));
    return Math.abs(nEff - nO);
  }
  return biref * (0.18 + 0.82 * Math.sin(theta) ** 2);
}

export function retardationNm(grain: Grain, thicknessMm: number): number {
  return thicknessMm * 1_000_000 * effectiveBirefringence(grain);
}

export function slowAlongReference(grain: Grain): boolean {
  const mineral = MINERAL_MAP.get(grain.mineralId);
  return mineral?.lengthFast ? false : true;
}

export function accessoryEffect(
  grain: Grain,
  stageDeg: number,
  accessoryAngleDeg = 45
): { relation: number; add: boolean; subtract: boolean; slowAngleDeg: number } {
  const vibrationAngle = grain.orientationDeg + stageDeg + grain.extinctionAngleDeg;
  const slowAngleDeg = vibrationAngle + (slowAlongReference(grain) ? 0 : 90);
  const relation = Math.cos(degToRad(2 * (slowAngleDeg - accessoryAngleDeg)));
  return {
    relation,
    add: relation > 0.25,
    subtract: relation < -0.25,
    slowAngleDeg: ((slowAngleDeg % 180) + 180) % 180
  };
}

const LEVY_REFERENCE: Array<[number, string]> = [
  [0, '全黑'],
  [60, '铁灰'],
  [130, '灰蓝'],
  [210, '灰白'],
  [270, '一级灰白/黄白'],
  [330, '浅黄'],
  [430, '橙黄'],
  [545, '一级红'],
  [575, '二级紫蓝'],
  [665, '二级蓝'],
  [760, '二级绿'],
  [880, '二级黄绿'],
  [970, '二级黄橙'],
  [1100, '二级红紫'],
  [1250, '三级蓝绿'],
  [1450, '三级黄橙'],
  [1650, '三级红/高级浅色过渡'],
  [2200, '高级浅色'],
  [4000, '高级白']
];

export function levyColorName(retardation: number): string {
  if (retardation >= 3500) return '高级白';
  let best = LEVY_REFERENCE[0];
  for (const item of LEVY_REFERENCE) {
    if (retardation >= item[0]) best = item;
  }
  return best[1];
}

export function orderNumber(retardation: number): string {
  if (retardation < 560) return '一级';
  if (retardation < 1120) return '二级';
  if (retardation < 1680) return '三级';
  if (retardation < 2240) return '四级';
  return '高级白序列';
}

export function nextExtinctionDeg(grain: Grain, twinParity: -1 | 0 | 1 = 0): number {
  const twin = twinParity * grain.twin.angleDeg;
  const value = (-(grain.orientationDeg + grain.extinctionAngleDeg + twin) % 90 + 90) % 90;
  return value;
}

export function formatNumber(value: number, digits = 3): string {
  return value.toFixed(digits);
}
