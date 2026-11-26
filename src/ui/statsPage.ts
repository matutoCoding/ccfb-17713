import { MINERAL_MAP } from '../data/minerals';
import { clearAttempts, getAttempts, getStudents, upsertStudent } from '../lib/db';
import { appData, saveStudentName } from '../state';
import type { AttemptRecord, Student } from '../types';
import { downloadJson, must } from './dom';

interface MineralStat {
  mineralId: string;
  total: number;
  correct: number;
}

export function renderStatsPage(root: HTMLElement): () => void {
  root.innerHTML = `
  <div class="page">
    <div class="page-head">
      <div>
        <div class="eyebrow">Score &amp; Accuracy Analytics</div>
        <h1>成绩统计</h1>
        <p class="page-desc">成绩记录和题库均保存在本机 IndexedDB。可按学生查看总正确率，并下钻到每一种矿物的识别正确率。</p>
      </div>
      <div class="btn-row">
        <button class="btn" id="exportBtn">导出 JSON</button>
        <button class="btn danger" id="clearMineBtn">清空当前学生记录</button>
      </div>
    </div>
    <div id="statsContent"><div class="loading">正在读取 IndexedDB 成绩…</div></div>
  </div>`;

  const host = must(root.querySelector<HTMLElement>('#statsContent'));
  let attempts: AttemptRecord[] = [];
  let students: Student[] = [];

  async function load(): Promise<void> {
    const student = await upsertStudent(appData.student.name, appData.student.id);
    saveStudentName(student.name, student.id);
    [attempts, students] = await Promise.all([getAttempts(student.id), getStudents()]);
    render();
  }

  function render(): void {
    const total = attempts.length;
    const correct = attempts.filter((a) => a.correct).length;
    const rate = total ? Math.round((correct / total) * 100) : 0;
    const avgMs = total ? Math.round(attempts.reduce((s, a) => s + a.elapsedMs, 0) / total) : 0;

    const byMineral = new Map<string, MineralStat>();
    for (const a of attempts) {
      const row = byMineral.get(a.mineralId) ?? { mineralId: a.mineralId, total: 0, correct: 0 };
      row.total += 1;
      if (a.correct) row.correct += 1;
      byMineral.set(a.mineralId, row);
    }
    const mineralRows = [...byMineral.values()].sort((a, b) => b.total - a.total);

    const allStudentMap = new Map<string, { name: string; total: number; correct: number }>();
    for (const s of students) allStudentMap.set(s.id, { name: s.name, total: 0, correct: 0 });
    // 当前视图只有当前学生明细；学生列表用于切换。全局汇总可在导出中获得。

    host.innerHTML = `
      <div class="score-strip">
        <div class="stat-tile"><div class="num">${total}</div><div class="label">累计答题</div></div>
        <div class="stat-tile"><div class="num" style="color:var(--good)">${correct}</div><div class="label">答对题数</div></div>
        <div class="stat-tile"><div class="num">${rate}%</div><div class="label">总正确率</div></div>
        <div class="stat-tile"><div class="num">${(avgMs / 1000).toFixed(1)}s</div><div class="label">平均用时</div></div>
      </div>

      <div class="stats-layout">
        <aside class="panel">
          <section class="card control-card">
            <h3>学生</h3>
            <div class="control-group">
              <label class="control-label" for="studentNameInput"><span>姓名/学号</span></label>
              <input id="studentNameInput" type="text" value="${appData.student.name.replace(/"/g, '&quot;')}" placeholder="输入姓名后回车" />
            </div>
            <div class="control-group">
              <label class="control-label" for="studentSelect"><span>本机学生</span></label>
              <select id="studentSelect">
                <option value="">切换到已有学生…</option>
                ${students.map((s) => `<option value="${s.id}" ${s.id === appData.student.id ? 'selected' : ''}>${s.name}</option>`).join('')}
              </select>
            </div>
            <div class="explanation">题库当前内置 ${appData.questions.length} 道诊断题、${appData.sections.length} 张程序生成薄片。</div>
          </section>

          <section class="card control-card">
            <h3>学生总览</h3>
            ${students.length ? students.map((s) => {
              // 列表只含档案；当前学生统计来自 attempts。其他学生记录可切换后查看。
              const active = s.id === appData.student.id;
              return `<div class="switch-row"><span>${s.name}</span><span class="tag ${active ? 'good' : ''}">${active ? '当前' : '档案'}</span></div>`;
            }).join('') : '<div class="empty">还没有学生档案</div>'}
          </section>
        </aside>

        <div class="panel">
          <section class="card control-card">
            <h3>按矿物种类统计正确率</h3>
            ${
              mineralRows.length
                ? mineralRows
                    .map((row) => {
                      const mineral = MINERAL_MAP.get(row.mineralId);
                      const pct = Math.round((row.correct / row.total) * 100);
                      const cls = pct >= 80 ? '' : pct >= 60 ? 'mid' : 'low';
                      return `
                        <div class="bar-row">
                          <span title="${mineral?.english ?? row.mineralId}">${mineral?.name ?? row.mineralId}</span>
                          <div class="bar-track"><div class="bar-fill ${cls}" style="width:${pct}%"></div></div>
                          <span>${row.correct}/${row.total} · ${pct}%</span>
                        </div>`;
                    })
                    .join('')
                : '<div class="empty">当前学生还没有答题记录。去鉴定练习完成第一题后，这里会按矿物生成正确率。</div>'
            }
          </section>

          <section class="card control-card">
            <h3>最近成绩</h3>
            ${
              attempts.length
                ? `<div class="table-wrap"><table>
              <thead><tr><th>时间</th><th>矿物</th><th>判定</th><th>学生答案</th><th>用时</th></tr></thead>
              <tbody>
                ${[...attempts]
                  .sort((a, b) => b.at - a.at)
                  .slice(0, 30)
                  .map((a) => {
                    const expected = MINERAL_MAP.get(a.mineralId)?.name ?? a.mineralId;
                    const given = a.givenMineralId === 'unknown' ? '未识别' : MINERAL_MAP.get(a.givenMineralId)?.name ?? a.givenMineralId;
                    return `<tr>
                      <td>${new Date(a.at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                      <td>${expected}</td>
                      <td><span class="tag ${a.correct ? 'good' : 'bad'}">${a.correct ? '正确' : '错误'}</span></td>
                      <td>${given}</td>
                      <td>${(a.elapsedMs / 1000).toFixed(1)}s</td>
                    </tr>`;
                  })
                  .join('')}
              </tbody></table></div>`
                : '<div class="empty">暂无记录</div>'
            }
          </section>
        </div>
      </div>`;

    const nameInput = host.querySelector<HTMLInputElement>('#studentNameInput');
    nameInput?.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter') {
        const student = await upsertStudent(nameInput.value);
        saveStudentName(student.name, student.id);
        await load();
      }
    });
    nameInput?.addEventListener('change', async () => {
      const student = await upsertStudent(nameInput.value);
      saveStudentName(student.name);
      await load();
    });
    host.querySelector<HTMLSelectElement>('#studentSelect')?.addEventListener('change', async (e) => {
      const id = (e.target as HTMLSelectElement).value;
      if (!id) return;
      const student = students.find((s) => s.id === id);
      if (student) {
        saveStudentName(student.name, student.id);
        await load();
      }
    });
  }

  root.querySelector('#exportBtn')?.addEventListener('click', async () => {
    const all = await getAttempts();
    downloadJson(`偏光实训成绩-${appData.student.id}-${new Date().toISOString().slice(0, 10)}.json`, all);
  });
  root.querySelector('#clearMineBtn')?.addEventListener('click', async () => {
    if (!window.confirm(`确定清空学生「${appData.student.name}」的全部答题记录吗？此操作不可恢复。`)) return;
    await clearAttempts(appData.student.id);
    attempts = [];
    render();
  });

  void load();
  return () => undefined;
}
