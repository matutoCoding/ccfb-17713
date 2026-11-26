import { MINERAL_MAP } from '../data/minerals';
import { choiceNameToMineralId } from '../data/questions';
import { SectionRenderer } from '../gl/renderer';
import { saveAttempt } from '../lib/db';
import { appData } from '../state';
import type { QuestionRecord } from '../types';
import { escapeHtml, must, toast } from './dom';

interface SessionStats {
  total: number;
  correct: number;
  streak: number;
}

export function renderPracticePage(root: HTMLElement, query: URLSearchParams): () => void {
  const requestedSection = query.get('section');
  const session: SessionStats = { total: 0, correct: 0, streak: 0 };
  let cleanupCurrent: (() => void) | null = null;

  root.innerHTML = `
  <div class="page">
    <div class="page-head">
      <div>
        <div class="eyebrow">Identification Drill</div>
        <h1>鉴定练习</h1>
        <p class="page-desc">系统从 IndexedDB 题库随机抽题并生成对应薄片。转动载物台、切换单偏光/正交偏光，观察多色性、解理、消光和双晶后选择矿物名；判题后给出鉴定解释，成绩按学生和矿物写入 IndexedDB。</p>
      </div>
      <div class="btn-row">
        <a class="btn" href="#/stats">查看成绩统计</a>
      </div>
    </div>
    <div class="score-strip" id="sessionStats"></div>
    <div id="practiceHost"></div>
  </div>`;

  const host = must(root.querySelector<HTMLElement>('#practiceHost'));
  const statsEl = must(root.querySelector<HTMLElement>('#sessionStats'));

  function updateStats(): void {
    const rate = session.total ? Math.round((session.correct / session.total) * 100) : 0;
    statsEl.innerHTML = `
      <div class="stat-tile"><div class="num">${session.total}</div><div class="label">本轮已答</div></div>
      <div class="stat-tile"><div class="num" style="color:var(--good)">${session.correct}</div><div class="label">答对</div></div>
      <div class="stat-tile"><div class="num">${rate}%</div><div class="label">本轮正确率</div></div>
      <div class="stat-tile"><div class="num" style="color:var(--accent)">${session.streak}</div><div class="label">连对</div></div>`;
  }

  function pickQuestion(excludeId?: string): QuestionRecord {
    let pool = appData.questions;
    if (requestedSection) pool = pool.filter((q) => q.sectionId === requestedSection);
    if (!pool.length) pool = appData.questions;
    if (pool.length > 1 && excludeId) pool = pool.filter((q) => q.id !== excludeId);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function mountQuestion(initial?: QuestionRecord): void {
    cleanupCurrent?.();
    const question = initial ?? pickQuestion();
    const section = appData.sections.find((s) => s.id === question.sectionId) ?? appData.sections[0];
    const expected = MINERAL_MAP.get(question.mineralId)!;
    const targetNumeric = Number(question.grainId.replace('grain-', ''));
    const startedAt = performance.now();

    host.innerHTML = `
      <div class="practice-layout">
        <div class="scope-card">
          <div class="scope-stage">
            <canvas id="practiceCanvas"></canvas>
            <div class="scope-hud">
              <span class="hud-pill" id="practiceModePill">XPL 正交偏光</span>
              <span class="hud-pill">金色脉冲 = 目标颗粒</span>
            </div>
            <div class="marker-layer" id="practiceMarker"></div>
          </div>
          <div style="padding:12px 6px 2px">
            <div class="segmented" style="max-width:360px;margin:0 auto 12px">
              <button class="btn" data-practice-mode="ppl">单偏光</button>
              <button class="btn active" data-practice-mode="xpl">正交偏光</button>
            </div>
            <label class="control-label" for="practiceStage"><span>载物台</span><output id="practiceStageValue">35°</output></label>
            <input id="practiceStage" type="range" min="0" max="360" step="0.1" value="35" />
            <div class="btn-row" style="justify-content:center;margin-top:10px">
              <button class="btn small" id="practiceAuto">自动旋转</button>
              <button class="btn small" id="practice45">45° 最大亮度</button>
            </div>
          </div>
        </div>

        <aside class="panel">
          <section class="card question-card">
            <div class="tag-row">
              <span class="tag">${question.difficulty}</span>
              ${question.tags.slice(0, 3).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join('')}
            </div>
            <h2 class="question-text">${escapeHtml(question.prompt.replace('「' + section.name + '」中，', '未知薄片中，'))}</h2>
            <form id="answerForm" class="btn-row" style="margin-bottom:12px">
              <input id="answerInput" list="mineralNameList" autocomplete="off" placeholder="也可直接输入矿物名后回车"
                style="flex:1;min-width:180px;padding:11px 12px;border-radius:12px;border:1px solid var(--line-strong);background:var(--panel-2);color:var(--text)" />
              <datalist id="mineralNameList">${appData.questions.length ? MINERAL_MAP && [...MINERAL_MAP.values()].map((m) => `<option value="${m.name}">`).join('') : ''}</datalist>
              <button class="btn primary" type="submit">判定</button>
            </form>
            <div class="choice-grid" id="choiceGrid">
              ${question.choices.map((name) => `<button class="choice" data-choice="${escapeHtml(name)}">${escapeHtml(name)}</button>`).join('')}
            </div>
            <div id="feedback"></div>
            <div class="btn-row" style="margin-top:14px">
              <button class="btn primary" id="nextQuestion" style="display:none">下一颗粒 / 下一片</button>
              <button class="btn" id="revealHint">先看观察提示</button>
            </div>
          </section>
          <section class="card control-card">
            <h3>观察清单</h3>
            <div id="hintBox" class="page-desc" style="font-size:14px;line-height:1.8">
              先在单偏光下看颜色、多色性、突起和解理；再到正交偏光下转动载物台，记录消光位、双晶和干涉色级序。
            </div>
          </section>
        </aside>
      </div>`;

    const canvas = must(host.querySelector<HTMLCanvasElement>('#practiceCanvas'));
    let renderer: SectionRenderer | null = null;
    try {
      renderer = new SectionRenderer(canvas);
      renderer.setSection(section);
      renderer.update({ mode: 'xpl', stageDeg: 35, highlightId: targetNumeric });
    } catch (error) {
      host.insertAdjacentHTML('afterbegin', `<div class="error-box">${error instanceof Error ? error.message : String(error)}</div>`);
    }

    const stageRange = must(host.querySelector<HTMLInputElement>('#practiceStage'));
    const stageValue = must(host.querySelector<HTMLOutputElement>('#practiceStageValue'));
    const modePill = must(host.querySelector<HTMLElement>('#practiceModePill'));
    const markerLayer = must(host.querySelector<HTMLElement>('#practiceMarker'));
    const marker = document.createElement('div');
    marker.className = 'grain-marker target';
    marker.textContent = '?';
    markerLayer.appendChild(marker);

    let stage = 35;
    let mode: 'ppl' | 'xpl' = 'xpl';
    let auto = false;
    let answered = false;
    let raf = 0;
    let last = performance.now();

    function placeMarker(): void {
      if (!renderer) return;
      const grain = section.grains.find((g) => g.numericId === targetNumeric);
      if (!grain) return;
      const p = renderer.worldToClient(grain.center[0], grain.center[1]);
      const rect = markerLayer.getBoundingClientRect();
      if (p) {
        marker.style.left = `${p.x - rect.left}px`;
        marker.style.top = `${p.y - rect.top}px`;
      }
    }

    function setMode(next: 'ppl' | 'xpl'): void {
      mode = next;
      renderer?.update({ mode });
      modePill.textContent = mode === 'ppl' ? 'PPL 单偏光' : 'XPL 正交偏光';
      host.querySelectorAll('[data-practice-mode]').forEach((btn) => {
        btn.classList.toggle('active', (btn as HTMLElement).dataset.practiceMode === mode);
      });
    }

    host.querySelectorAll<HTMLButtonElement>('[data-practice-mode]').forEach((btn) => {
      btn.addEventListener('click', () => setMode(btn.dataset.practiceMode as 'ppl' | 'xpl'));
    });
    stageRange.addEventListener('input', () => {
      auto = false;
      stage = Number(stageRange.value);
      stageValue.textContent = `${Math.round(stage)}°`;
      renderer?.update({ stageDeg: stage });
    });
    host.querySelector('#practiceAuto')?.addEventListener('click', (e) => {
      auto = !auto;
      (e.currentTarget as HTMLButtonElement).classList.toggle('active', auto);
    });
    host.querySelector('#practice45')?.addEventListener('click', () => {
      auto = false;
      stage = 45;
      stageRange.value = '45';
      stageValue.textContent = '45°';
      renderer?.update({ stageDeg: 45 });
    });

    host.querySelector('#revealHint')?.addEventListener('click', () => {
      const hint = must(host.querySelector<HTMLElement>('#hintBox'));
      hint.innerHTML = `<ul style="margin:0;padding-left:18px">${expected.clues.map((c) => `<li>${escapeHtml(c)}（提交后会给出完整解释）</li>`).join('')}</ul>`;
    });

    async function answer(givenId: string, clickedButton?: HTMLButtonElement): Promise<void> {
      if (answered) return;
      answered = true;
      const correct = givenId === question.mineralId;
      session.total += 1;
      if (correct) {
        session.correct += 1;
        session.streak += 1;
      } else {
        session.streak = 0;
      }
      updateStats();

      host.querySelectorAll<HTMLButtonElement>('.choice').forEach((btn) => {
        btn.disabled = true;
        if (btn.dataset.choice === expected.name) btn.classList.add('correct');
      });
      if (!correct && clickedButton) clickedButton.classList.add('wrong');
      const answerInput = host.querySelector<HTMLInputElement>('#answerInput');
      if (answerInput) answerInput.disabled = true;

      const feedback = must(host.querySelector<HTMLElement>('#feedback'));
      feedback.innerHTML = `
        <div class="feedback ${correct ? 'good' : 'bad'}">
          <b>${correct ? '判对：' : `判错，正确答案是 ${expected.name}。`}</b><br>
          ${escapeHtml(question.explanation)}
        </div>`;
      const nextBtn = must(host.querySelector<HTMLButtonElement>('#nextQuestion'));
      nextBtn.style.display = 'inline-flex';
      nextBtn.focus();

      try {
        await saveAttempt({
          uuid:
            globalThis.crypto?.randomUUID?.() ??
            `attempt-${Date.now()}-${Math.random().toString(16).slice(2)}`,
          studentId: appData.student.id,
          studentName: appData.student.name,
          questionId: question.id,
          sectionId: question.sectionId,
          grainId: question.grainId,
          mineralId: question.mineralId,
          givenMineralId: givenId,
          correct,
          mode: 'practice',
          elapsedMs: Math.round(performance.now() - startedAt),
          at: Date.now()
        });
      } catch (error) {
        console.error(error);
        toast('成绩保存失败，请检查浏览器 IndexedDB 设置');
      }
    }

    host.querySelectorAll<HTMLButtonElement>('.choice').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.choice ?? '';
        void answer(choiceNameToMineralId(name) ?? 'unknown', btn);
      });
    });

    host.querySelector<HTMLFormElement>('#answerForm')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const input = must(host.querySelector<HTMLInputElement>('#answerInput'));
      const typed = input.value.trim();
      const exact = choiceNameToMineralId(typed);
      const fuzzy = exact
        ? undefined
        : [...MINERAL_MAP.values()].find(
            (m) => typed.length >= 2 && (m.name.includes(typed) || typed.includes(m.name))
          )?.id;
      void answer(exact ?? fuzzy ?? 'unknown');
    });
    host.querySelector('#nextQuestion')?.addEventListener('click', () => mountQuestion(pickQuestion(question.id)));

    function tick(now: number): void {
      const dt = Math.min(50, now - last);
      last = now;
      if (renderer) {
        if (auto) {
          stage = (stage + dt * 0.018) % 360;
          stageRange.value = String(Math.round(stage));
          stageValue.textContent = `${Math.round(stage)}°`;
          renderer.update({ stageDeg: stage });
        }
        renderer.render(now);
        placeMarker();
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);

    cleanupCurrent = () => {
      cancelAnimationFrame(raf);
      renderer?.dispose();
    };
  }

  updateStats();
  mountQuestion();
  return () => cleanupCurrent?.();
}
