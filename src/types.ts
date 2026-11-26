export type RockTypeId = 'granite' | 'basalt' | 'marble' | 'calibration';
export type LightMode = 'ppl' | 'xpl';
export type AccessoryId = 'none' | 'gypsum' | 'wedge';
export type OpticClass = 'isotropic' | 'uniaxial' | 'biaxial';
export type TwinMode = 'none' | 'polysynthetic' | 'simple';

export interface AbsorptionColor {
  /** 振动方向一的线性透射色，0~1 */
  x: [number, number, number];
  /** 振动方向二的线性透射色，0~1 */
  y: [number, number, number];
}

export interface MineralDef {
  id: string;
  name: string;
  english: string;
  formula: string;
  crystalSystem: string;
  opticClass: OpticClass;
  opticSign?: 'positive' | 'negative';
  twoVDeg?: number;
  /** 一轴晶为 No、Ne；二轴晶为 α、β、γ */
  refractiveIndices: number[];
  birefringence: number;
  absorption: AbsorptionColor;
  pleochroism: '无' | '弱' | '明显' | '强';
  cleavage: string;
  extinction: '全消光' | '平行消光' | '对称消光' | '斜消光' | '波状消光';
  /** 最大消光角，度；教学模型在颗粒间作随机变化 */
  extinctionAngleDeg: number;
  lengthFast?: boolean;
  twins?: string;
  hardness: string;
  relief: string;
  clues: string[];
  explanation: string;
}

export interface GrainTwin {
  mode: TwinMode;
  /** 聚片双晶纹间距，mm */
  widthMm: number;
  /** 双晶两半光性方位偏角的一半，度 */
  angleDeg: number;
}

export interface Grain {
  id: string;
  numericId: number;
  mineralId: string;
  /** mm 坐标，按顺序排列的凸多边形 */
  polygon: Array<[number, number]>;
  center: [number, number];
  radius: number;
  /** 颗粒/解理参考方向，度 */
  orientationDeg: number;
  /** 光轴与显微镜光轴(z)夹角，度；90° 时双折射率效应最大 */
  opticAxisThetaDeg: number;
  opticAxisPhiDeg: number;
  extinctionAngleDeg: number;
  cleavagePattern: 'none' | 'one' | 'amphibole' | 'pyroxene' | 'rhombohedral';
  cleavageSpacingMm: number;
  twin: GrainTwin;
  /** 0 为不透明，1 为完全透明 */
  transparency: number;
  seed: number;
  /** 生成题库时优先挑这些诊断颗粒 */
  diagnostic?: boolean;
  label?: string;
}

export interface ThinSection {
  id: string;
  rockTypeId: RockTypeId;
  rockName: string;
  name: string;
  description: string;
  /** 薄片标准厚度，mm */
  thicknessMm: number;
  widthMm: number;
  heightMm: number;
  objectiveMagnification: number;
  grains: Grain[];
  generatedAt: number;
  seed: number;
}

export interface RockType {
  id: RockTypeId;
  name: string;
  english: string;
  description: string;
  texture: string;
  assemblage: string[];
  color: string;
}

export interface QuestionRecord {
  id: string;
  sectionId: string;
  grainId: string;
  mineralId: string;
  prompt: string;
  choices: string[];
  explanation: string;
  difficulty: '基础' | '进阶';
  tags: string[];
  createdAt: number;
}

export interface AttemptRecord {
  id?: number;
  uuid: string;
  studentId: string;
  studentName: string;
  questionId: string;
  sectionId: string;
  grainId: string;
  mineralId: string;
  givenMineralId: string;
  correct: boolean;
  mode: 'practice' | 'quick';
  elapsedMs: number;
  at: number;
}

export interface Student {
  id: string;
  name: string;
  lastAt: number;
}
