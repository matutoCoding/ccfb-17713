import type { MineralDef, RockType } from '../types';

export const MINERALS: MineralDef[] = [
  {
    id: 'quartz',
    name: '石英',
    english: 'Quartz',
    formula: 'SiO₂',
    crystalSystem: '三方晶系',
    opticClass: 'uniaxial',
    opticSign: 'positive',
    refractiveIndices: [1.544, 1.553],
    birefringence: 0.009,
    absorption: {
      x: [0.96, 0.955, 0.93],
      y: [0.9, 0.91, 0.94]
    },
    pleochroism: '无',
    cleavage: '无解理，常见裂纹',
    extinction: '波状消光',
    extinctionAngleDeg: 0,
    lengthFast: true,
    hardness: '7',
    relief: '低正突起',
    clues: ['无色透明、表面较干净', '无解理，多见波状消光', '一级灰白—一级黄白干涉色', '正低突起，干涉色低'],
    explanation:
      '石英的双折射率约 0.009。标准薄片厚度 0.030 mm 时，光程差 R = dΔn ≈ 30000×0.009 = 270 nm，对应米歇尔—列维色表的一级灰白/黄白；因无明显解理且常波状消光，可与长石区别。'
  },
  {
    id: 'kfeldspar',
    name: '钾长石',
    english: 'K-feldspar / Orthoclase',
    formula: 'KAlSi₃O₈',
    crystalSystem: '单斜晶系',
    opticClass: 'biaxial',
    opticSign: 'negative',
    twoVDeg: 64,
    refractiveIndices: [1.518, 1.522, 1.525],
    birefringence: 0.007,
    absorption: {
      x: [0.95, 0.88, 0.86],
      y: [0.96, 0.92, 0.9]
    },
    pleochroism: '无',
    cleavage: '两组近直角完全解理',
    extinction: '斜消光',
    extinctionAngleDeg: 12,
    twins: '卡式简单双晶，两半交替消光',
    hardness: '6',
    relief: '低负突起',
    clues: ['常带浅肉红色调，镜下多污浊', '卡式双晶常见', '一级灰干涉色', '低负—低正突起，两组解理'],
    explanation:
      '钾长石双折射率仅约 0.007，标准薄片中为一级灰。卡式双晶由两个光性方位不同的单体组成，转动物台时两半会交替到达消光位；这是花岗岩中区别于石英的重要证据。'
  },
  {
    id: 'plagioclase',
    name: '斜长石',
    english: 'Plagioclase',
    formula: '(Na,Ca)AlSi₃O₈',
    crystalSystem: '三斜晶系',
    opticClass: 'biaxial',
    opticSign: 'positive',
    twoVDeg: 78,
    refractiveIndices: [1.529, 1.533, 1.539],
    birefringence: 0.01,
    absorption: {
      x: [0.94, 0.94, 0.92],
      y: [0.89, 0.91, 0.94]
    },
    pleochroism: '无',
    cleavage: '两组完全解理',
    extinction: '斜消光',
    extinctionAngleDeg: 18,
    twins: '聚片双晶，细密双晶纹交替消光',
    hardness: '6–6.5',
    relief: '低正突起',
    clues: ['特征聚片双晶', '一级灰—灰白干涉色', '板状晶形和解理', '消光角随牌号变化'],
    explanation:
      '斜长石的聚片双晶由一系列光性方位对称的薄片组成。相邻双晶纹的消光位相差约一个消光角的两倍，因此转动物台时细密条带会明暗交替。干涉色通常为一级灰至灰白。'
  },
  {
    id: 'biotite',
    name: '黑云母',
    english: 'Biotite',
    formula: 'K(Mg,Fe)₃(AlSi₃O₁₀)(OH)₂',
    crystalSystem: '单斜晶系',
    opticClass: 'biaxial',
    opticSign: 'negative',
    twoVDeg: 10,
    refractiveIndices: [1.595, 1.64, 1.65],
    birefringence: 0.05,
    absorption: {
      x: [0.72, 0.5, 0.32],
      y: [0.16, 0.09, 0.055]
    },
    pleochroism: '强',
    cleavage: '一组极完全解理',
    extinction: '平行消光',
    extinctionAngleDeg: 3,
    hardness: '2.5–3',
    relief: '中正突起',
    clues: ['褐/黄褐色强多色性', '一组极完全解理', '转物台颜色明显深浅变化', '干涉色常被本身吸收色掩盖'],
    explanation:
      '黑云母具有很强的吸收性和多色性：解理方向与偏光振动方向平行时呈深褐—黑褐色，正交时浅黄褐。其双折射率虽可达约 0.04–0.06，但强吸收色常使二级—三级干涉色看起来偏褐、不够鲜艳。'
  },
  {
    id: 'muscovite',
    name: '白云母',
    english: 'Muscovite',
    formula: 'KAl₂(AlSi₃O₁₀)(OH)₂',
    crystalSystem: '单斜晶系',
    opticClass: 'biaxial',
    opticSign: 'negative',
    twoVDeg: 40,
    refractiveIndices: [1.552, 1.582, 1.615],
    birefringence: 0.036,
    absorption: {
      x: [0.96, 0.95, 0.9],
      y: [0.82, 0.86, 0.95]
    },
    pleochroism: '弱',
    cleavage: '一组极完全解理',
    extinction: '平行消光',
    extinctionAngleDeg: 2,
    hardness: '2.5–3',
    relief: '低—中正突起',
    clues: ['无色或极浅色调', '片状、一组极完全解理', '二至三级鲜艳干涉色', '平行消光'],
    explanation:
      '白云母双折射率约 0.036，0.030 mm 薄片的光程差约 1080 nm，常出现二级顶部至三级的明亮干涉色；片状形态和极完全解理是主要鉴定特征。'
  },
  {
    id: 'hornblende',
    name: '普通角闪石',
    english: 'Hornblende',
    formula: '(Ca,Na)₂(Mg,Fe,Al)₅Si₈O₂₂(OH)₂',
    crystalSystem: '单斜晶系',
    opticClass: 'biaxial',
    opticSign: 'negative',
    twoVDeg: 80,
    refractiveIndices: [1.615, 1.635, 1.65],
    birefringence: 0.024,
    absorption: {
      x: [0.55, 0.72, 0.55],
      y: [0.08, 0.28, 0.16]
    },
    pleochroism: '强',
    cleavage: '两组完全解理，夹角约 56°/124°',
    extinction: '斜消光',
    extinctionAngleDeg: 20,
    hardness: '5–6',
    relief: '中正—高正突起',
    clues: ['绿色调多色性', '长柱状，两组角闪石式解理', '斜消光，消光角约 15°–25°', '二级干涉色但常受绿色吸收影响'],
    explanation:
      '普通角闪石以绿色多色性、56°/124° 两组解理和较小的斜消光角区别于辉石。最大消光角通常约 15°–25°；辉石的消光角更大，常接近 35°–45°。'
  },
  {
    id: 'augite',
    name: '普通辉石',
    english: 'Augite',
    formula: '(Ca,Na)(Mg,Fe,Al,Ti)(Si,Al)₂O₆',
    crystalSystem: '单斜晶系',
    opticClass: 'biaxial',
    opticSign: 'positive',
    twoVDeg: 58,
    refractiveIndices: [1.671, 1.695, 1.725],
    birefringence: 0.026,
    absorption: {
      x: [0.72, 0.76, 0.68],
      y: [0.2, 0.27, 0.2]
    },
    pleochroism: '弱',
    cleavage: '两组完全解理，夹角约 87°/93°',
    extinction: '斜消光',
    extinctionAngleDeg: 42,
    twins: '可见简单双晶',
    hardness: '5.5–6',
    relief: '高正突起',
    clues: ['短柱状、横切面近八边形', '近直角两组解理', '消光角大，约 35°–45°', '二级干涉色，突起高'],
    explanation:
      '普通辉石的折射率明显高于树胶，高正突起显著；其斜消光角常达 35°–45°，大于普通角闪石。近直角解理和短柱状晶形也是玄武岩中常见特征。'
  },
  {
    id: 'olivine',
    name: '橄榄石',
    english: 'Olivine',
    formula: '(Mg,Fe)₂SiO₄',
    crystalSystem: '斜方晶系',
    opticClass: 'biaxial',
    opticSign: 'positive',
    twoVDeg: 88,
    refractiveIndices: [1.653, 1.67, 1.689],
    birefringence: 0.036,
    absorption: {
      x: [0.78, 0.86, 0.55],
      y: [0.95, 0.91, 0.66]
    },
    pleochroism: '弱',
    cleavage: '解理不完全，多见不规则裂纹',
    extinction: '平行消光',
    extinctionAngleDeg: 0,
    hardness: '6.5–7',
    relief: '高正突起',
    clues: ['无色—浅黄绿', '高正突起、裂纹发育', '二至三级干涉色', '自形—半自形粒状'],
    explanation:
      '橄榄石双折射率约 0.035–0.04，标准薄片光程差超过 1000 nm，可见二级顶部至三级鲜艳干涉色。它解理不发育但裂纹多，且蚀变后常出现伊丁石/蛇纹石边。'
  },
  {
    id: 'calcite',
    name: '方解石',
    english: 'Calcite',
    formula: 'CaCO₃',
    crystalSystem: '三方晶系',
    opticClass: 'uniaxial',
    opticSign: 'negative',
    refractiveIndices: [1.658, 1.486],
    birefringence: 0.172,
    absorption: {
      x: [0.96, 0.95, 0.9],
      y: [0.86, 0.9, 0.96]
    },
    pleochroism: '弱',
    cleavage: '三组完全菱面体解理',
    extinction: '对称消光',
    extinctionAngleDeg: 0,
    twins: '常见聚片双晶',
    hardness: '3',
    relief: '闪突起明显',
    clues: ['高级白干涉色', 'Δn 很大，约 0.172', '三组菱面体解理', '闪突起和聚片双晶'],
    explanation:
      '方解石的双折射率高达约 0.172。0.030 mm 薄片的光程差 R ≈ 30000×0.172 = 5160 nm，可见光内存在许多级干涉条带，光谱积分后混合成高级白，而不是某一种鲜艳颜色。'
  },
  {
    id: 'magnetite',
    name: '磁铁矿',
    english: 'Magnetite',
    formula: 'Fe₃O₄',
    crystalSystem: '等轴晶系',
    opticClass: 'isotropic',
    refractiveIndices: [2.42],
    birefringence: 0,
    absorption: {
      x: [0.02, 0.022, 0.025],
      y: [0.012, 0.014, 0.017]
    },
    pleochroism: '无',
    cleavage: '无解理',
    extinction: '全消光',
    extinctionAngleDeg: 0,
    hardness: '5.5–6.5',
    relief: '极高正突起（不透明）',
    clues: ['不透明黑色', '正交偏光下全黑', '金属矿物/等轴晶系均质体', '常呈自形粒状'],
    explanation:
      '磁铁矿是不透明金属矿物，反射光下才显示金属光泽；透射偏光中几乎全黑。等轴晶系为光性均质体，正交偏光下转物台始终全消光。'
  }
];

export const MINERAL_MAP = new Map(MINERALS.map((m) => [m.id, m]));

export const ROCK_TYPES: RockType[] = [
  {
    id: 'granite',
    name: '花岗岩',
    english: 'Granite',
    description: '酸性深成侵入岩，典型花岗结构，颗粒较粗，石英和长石含量高。',
    texture: '中粗粒—粗粒花岗结构、块状构造',
    assemblage: ['石英', '钾长石', '斜长石', '黑云母', '白云母'],
    color: '#d9a7a0'
  },
  {
    id: 'basalt',
    name: '玄武岩',
    english: 'Basalt',
    description: '基性喷出岩，基质细密，可见斜长石、辉石和橄榄石斑晶。',
    texture: '斑状结构、间粒/间隐结构，可含气孔',
    assemblage: ['斜长石', '普通辉石', '橄榄石', '磁铁矿'],
    color: '#59616a'
  },
  {
    id: 'marble',
    name: '大理岩',
    english: 'Marble',
    description: '碳酸盐矿物经变质作用重结晶形成，方解石颗粒呈镶嵌变晶结构。',
    texture: '粒状变晶结构、块状构造，常见聚片双晶',
    assemblage: ['方解石', '少量白云母', '少量石英'],
    color: '#b9d7e8'
  },
  {
    id: 'calibration',
    name: '光学标定片',
    english: 'Optical Calibration',
    description: '用于核对标准 0.030 mm 厚度下石英一级灰白与方解石高级白的虚拟标定片。',
    texture: '两个最大双折射率方位的诊断颗粒',
    assemblage: ['石英', '方解石'],
    color: '#f4f1e8'
  }
];
