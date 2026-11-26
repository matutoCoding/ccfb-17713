import { ensureSeeded } from './lib/db';
import type { QuestionRecord, ThinSection } from './types';

export interface StudentState {
  id: string;
  name: string;
}

const STUDENT_KEY = 'rock-lab-student';

export const appData: {
  ready: boolean;
  sections: ThinSection[];
  questions: QuestionRecord[];
  student: StudentState;
} = {
  ready: false,
  sections: [],
  questions: [],
  student: loadStudent()
};

function loadStudent(): StudentState {
  try {
    const raw = localStorage.getItem(STUDENT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StudentState;
      if (parsed.name) return { id: parsed.id || parsed.name, name: parsed.name };
    }
  } catch {
    /* localStorage 不可用时使用临时学生 */
  }
  return { id: 'guest', name: '同学' };
}

export function saveStudentName(name: string, explicitId?: string): StudentState {
  const trimmed = name.trim() || '未署名同学';
  const id = explicitId?.trim() || (name.trim() ? trimmed : 'guest');
  appData.student = { id, name: trimmed };
  try {
    localStorage.setItem(STUDENT_KEY, JSON.stringify(appData.student));
  } catch {
    /* ignore */
  }
  return appData.student;
}

export async function initAppData(): Promise<void> {
  if (appData.ready) return;
  const seeded = await ensureSeeded();
  appData.sections = seeded.sections;
  appData.questions = seeded.questions;
  appData.ready = true;
}

export function getSection(id?: string | null): ThinSection | undefined {
  if (id) {
    const exact = appData.sections.find((s) => s.id === id);
    if (exact) return exact;
  }
  return appData.sections.find((s) => s.rockTypeId === 'granite') ?? appData.sections[0];
}
