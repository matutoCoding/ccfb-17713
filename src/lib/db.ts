import { openDB, type IDBPDatabase } from 'idb';
import { generateAllSections } from '../data/sections';
import { buildQuestionBank } from '../data/questions';
import type { AttemptRecord, QuestionRecord, Student, ThinSection } from '../types';

const DB_NAME = 'rock-optical-lab';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('sections')) {
          db.createObjectStore('sections', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('questions')) {
          const store = db.createObjectStore('questions', { keyPath: 'id' });
          store.createIndex('mineralId', 'mineralId');
          store.createIndex('sectionId', 'sectionId');
          store.createIndex('difficulty', 'difficulty');
        }
        if (!db.objectStoreNames.contains('attempts')) {
          const store = db.createObjectStore('attempts', { keyPath: 'id', autoIncrement: true });
          store.createIndex('uuid', 'uuid', { unique: true });
          store.createIndex('studentId', 'studentId');
          store.createIndex('mineralId', 'mineralId');
          store.createIndex('at', 'at');
          store.createIndex('student_mineral', ['studentId', 'mineralId']);
        }
        if (!db.objectStoreNames.contains('students')) {
          db.createObjectStore('students', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta');
        }
      }
    });
  }
  return dbPromise;
}

export async function ensureSeeded(): Promise<{ sections: ThinSection[]; questions: QuestionRecord[] }> {
  const db = await getDb();
  const seedVersion = 3;
  const seededVersion = await db.get('meta', 'seedVersion');
  const sections = generateAllSections();
  if (seededVersion !== seedVersion) {
    const questions = buildQuestionBank(sections);
    const tx = db.transaction(['sections', 'questions', 'meta'], 'readwrite');
    await Promise.all([
      ...sections.map((section) => tx.objectStore('sections').put(section)),
      ...questions.map((q) => tx.objectStore('questions').put(q)),
      tx.objectStore('meta').put(seedVersion, 'seedVersion'),
      tx.done
    ]);
    return { sections, questions };
  }
  const [storedSections, questions] = await Promise.all([
    db.getAll('sections') as Promise<ThinSection[]>,
    db.getAll('questions') as Promise<QuestionRecord[]>
  ]);
  // 开发期若内置薄片版本增加，补齐缺失数据而不覆盖成绩。
  if (storedSections.length < sections.length || questions.length < 20) {
    const freshQuestions = buildQuestionBank(sections);
    const tx = db.transaction(['sections', 'questions', 'meta'], 'readwrite');
    await Promise.all([
      ...sections.map((section) => tx.objectStore('sections').put(section)),
      ...freshQuestions.map((q) => tx.objectStore('questions').put(q)),
      tx.objectStore('meta').put(seedVersion, 'seedVersion'),
      tx.done
    ]);
    return { sections, questions: freshQuestions };
  }
  return { sections: storedSections, questions };
}

export async function getAllQuestions(): Promise<QuestionRecord[]> {
  const db = await getDb();
  return db.getAll('questions');
}

export async function saveAttempt(attempt: Omit<AttemptRecord, 'id'>): Promise<number> {
  const db = await getDb();
  const id = (await db.add('attempts', attempt)) as number;
  return id;
}

export async function getAttempts(studentId?: string): Promise<AttemptRecord[]> {
  const db = await getDb();
  if (studentId) return db.getAllFromIndex('attempts', 'studentId', studentId);
  return db.getAll('attempts');
}

export async function upsertStudent(name: string, explicitId?: string): Promise<Student> {
  const trimmedName = name.trim();
  const id = explicitId?.trim() || trimmedName || 'guest';
  const student: Student = { id, name: trimmedName || '未署名同学', lastAt: Date.now() };
  const db = await getDb();
  await db.put('students', student);
  return student;
}

export async function getStudents(): Promise<Student[]> {
  const db = await getDb();
  return db.getAll('students');
}

export async function clearAttempts(studentId?: string): Promise<void> {
  const db = await getDb();
  if (!studentId) {
    await db.clear('attempts');
    return;
  }
  const tx = db.transaction('attempts', 'readwrite');
  const index = tx.store.index('studentId');
  let cursor = await index.openCursor(IDBKeyRange.only(studentId));
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
  await tx.done;
}
