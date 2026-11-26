import { MINERALS, MINERAL_MAP } from './minerals';
import { mulberry32 } from '../lib/rng';
import type { QuestionRecord, ThinSection } from '../types';

function shuffled<T>(items: T[], seed: number): T[] {
  const rng = mulberry32(seed);
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildQuestionBank(sections: ThinSection[]): QuestionRecord[] {
  const questions: QuestionRecord[] = [];
  let n = 0;
  for (const section of sections) {
    if (section.rockTypeId === 'calibration') continue;
    const diagnosticGrains = section.grains.filter((g) => g.diagnostic);
    const selectedGrains: typeof diagnosticGrains = [];
    const usedMineral = new Set<string>();
    const usedGrain = new Set<string>();

    // 每个薄片、每种矿物至少保留一道诊断题。
    for (const grain of diagnosticGrains) {
      if (usedMineral.has(grain.mineralId)) continue;
      usedMineral.add(grain.mineralId);
      usedGrain.add(grain.id);
      selectedGrains.push(grain);
    }
    // 再补充不同颗粒，避免题库只有每种矿物的第一道。
    for (const grain of diagnosticGrains) {
      if (selectedGrains.length >= 10) break;
      if (usedGrain.has(grain.id)) continue;
      usedGrain.add(grain.id);
      selectedGrains.push(grain);
    }

    for (const grain of selectedGrains) {
      const mineral = MINERAL_MAP.get(grain.mineralId);
      if (!mineral) continue;
      n++;
      const sameRockIds = new Set(
        section.grains.map((g) => g.mineralId).filter((id) => id !== grain.mineralId)
      );
      const distractors = [...sameRockIds];
      const rng = mulberry32(9000 + n * 131);
      while (distractors.length < 5) {
        const candidate = MINERALS[Math.floor(rng() * MINERALS.length)].id;
        if (candidate !== grain.mineralId && !distractors.includes(candidate)) distractors.push(candidate);
      }
      const choiceIds = shuffled([grain.mineralId, ...distractors.slice(0, 5)], 7000 + n);
      questions.push({
        id: `q-${section.id}-${grain.id}`,
        sectionId: section.id,
        grainId: grain.id,
        mineralId: grain.mineralId,
        prompt: `在「${section.name}」中，目标颗粒的镜下特征最符合哪一种矿物？`,
        choices: choiceIds.map((id) => MINERAL_MAP.get(id)?.name ?? id),
        explanation: mineral.explanation,
        difficulty: n % 3 === 0 ? '进阶' : '基础',
        tags: [section.rockName, mineral.crystalSystem, mineral.extinction, ...(mineral.twins ? ['双晶'] : [])],
        createdAt: 1790000000000 + n * 60000
      });
    }
  }
  return questions;
}

export function choiceNameToMineralId(name: string): string | undefined {
  return MINERALS.find((m) => m.name === name)?.id;
}
