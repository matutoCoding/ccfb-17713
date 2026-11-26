import { MINERALS } from '../data/minerals';
import { ConoscopeRenderer } from '../gl/conoscopeRenderer';
import { must } from './dom';

const PRESETS = MINERALS.filter((m) => m.opticClass !== 'isotropic' && ['quartz', 'calcite', 'plagioclase', 'kfeldspar', 'augite', 'hornblende', 'olivine', 'biotite', 'muscovite'].includes(m.id));

export function renderConoscopyPage(root: HTMLElement, query: URLSearchParams): () => void {
  const initialMineral = query.get('mineral') ?? 'quartz';
  root.innerHTML = `
  <div class="page">
    <div class="page-head">
      <div>
        <div class="eyebrow">Conoscopic Interference Figure</div>
        <h1>锥光镜与干涉图</h1>
        <p class="page-desc">加入聚光镜与勃氏镜后观察方向空间。一轴晶为黑十字与同心等色环；二轴晶可见两个光轴出露点、双曲线黑臂及光轴角 2V。颜色仍由同一套实时光谱积分 LUT 生成。</p>
      </div>
    </div>
    <div class="lab-grid">
      <div class="scope-card">
        <div class="scope-stage">
          <canvas id="conoCanvas" aria-label="锥光干涉图"></canvas>
          <div class="scope-hud"><span class="hud-pill" id="conoKindPill">一轴晶</span><span class="hud-pill" id="cono2VPill">2V —</span></div>
          <div class="scope-corner">转动载物台观察黑十字/黑臂变化</div>
        </div>
      </div>
      <aside class="panel">
        <section class="card control-card">
          <h3>矿物与光轴参数</h3>
          <div class="control-group">
            <label class="control-label" for="mineralPreset"><span>教学预设</span></label>
            <select id="mineralPreset">
              ${PRESETS.map((m) => `<option value="${m.id}" ${m.id === initialMineral ? 'selected' : ''}>${m.name} · ${m.opticClass === 'uniaxial' ? '一轴晶' : '二轴晶'}${m.twoVDeg ? ` · 2V ${m.twoVDeg}°` : ''}</option>`).join('')}
            </select>
          </div>
          <div class="control-group">
            <label class="control-label" for="conoStage"><span>载物台转角</span><output id="conoStageValue">45°</output></label>
            <input id="conoStage" type="range" min="0" max="360" step="0.1" value="45" />
          </div>
          <div class="btn-row">
            <button class="btn small" id="conoAuto">自动旋转</button>
            <button class="btn small" id="cono0">0°（光轴面平行偏光）</button>
            <button class="btn small" id="cono45">45°（双曲线最清楚）</button>
          </div>
          <div class="control-group" style="margin-top:14px">
            <label class="control-label" for="twoVRange"><span>二轴晶光轴角 2V</span><output id="twoVValue">78°</output></label>
            <input id="twoVRange" type="range" min="8" max="88" step="1" value="78" />
          </div>
          <div class="control-group">
            <label class="control-label" for="conoBiref"><span>双折射率 Δn</span><output id="conoBirefValue">0.010</output></label>
            <input id="conoBiref" type="range" min="0.002" max="0.18" step="0.001" value="0.010" />
          </div>
        </section>
        <section class="card control-card">
          <h3>判读</h3>
          <div id="conoInfo" class="explanation"></div>
        </section>
      </aside>
    </div>
  </div>`;

  const canvas = must(root.querySelector<HTMLCanvasElement>('#conoCanvas'));
  let renderer: ConoscopeRenderer | null = null;
  try {
    renderer = new ConoscopeRenderer(canvas);
  } catch (error) {
    canvas.insertAdjacentHTML('afterend', `<div class="error-box">${error instanceof Error ? error.message : String(error)}</div>`);
    return () => undefined;
  }

  const presetSelect = must(root.querySelector<HTMLSelectElement>('#mineralPreset'));
  const stageRange = must(root.querySelector<HTMLInputElement>('#conoStage'));
  const stageValue = must(root.querySelector<HTMLOutputElement>('#conoStageValue'));
  const twoVRange = must(root.querySelector<HTMLInputElement>('#twoVRange'));
  const twoVValue = must(root.querySelector<HTMLOutputElement>('#twoVValue'));
  const birefRange = must(root.querySelector<HTMLInputElement>('#conoBiref'));
  const birefValue = must(root.querySelector<HTMLOutputElement>('#conoBirefValue'));
  const kindPill = must(root.querySelector<HTMLElement>('#conoKindPill'));
  const twoVPill = must(root.querySelector<HTMLElement>('#cono2VPill'));
  const info = must(root.querySelector<HTMLElement>('#conoInfo'));
  const autoBtn = must(root.querySelector<HTMLButtonElement>('#conoAuto'));

  let auto = false;
  let raf = 0;
  let last = performance.now();

  function applyPreset(id: string): void {
    const mineral = MINERALS.find((m) => m.id === id) ?? PRESETS[0];
    const kind = mineral.opticClass === 'uniaxial' ? 1 : 2;
    const twoV = mineral.twoVDeg ?? 60;
    renderer?.update({
      opticKind: kind as 1 | 2,
      twoVDeg: twoV,
      birefringence: mineral.birefringence
    });
    twoVRange.value = String(twoV);
    birefRange.value = String(mineral.birefringence);
    twoVValue.textContent = `${twoV}°`;
    birefValue.textContent = mineral.birefringence.toFixed(3);
    kindPill.textContent = kind === 1 ? '一轴晶黑十字' : '二轴晶双曲线';
    twoVPill.textContent = kind === 1 ? (mineral.opticSign === 'positive' ? '一轴正晶' : '一轴负晶') : `2V ≈ ${twoV}°`;
    info.innerHTML = `
      <b>${mineral.name}（${mineral.english}）</b><br>
      ${kind === 1
        ? '光轴与显微镜轴接近平行时，黑十字交点对应光轴出露点；转动物台，中心黑十字方向基本不变。干涉色环越向外级序越高。'
        : `两个黑点为光轴出露点，间距随 2V 增大而展开。光轴面与上下偏光振动方向平行时呈黑十字；转至 45° 时分裂为两条双曲线黑臂，双曲线顶点即光轴点。`}
      <br><br>${mineral.explanation}`;
  }

  presetSelect.addEventListener('change', () => applyPreset(presetSelect.value));
  stageRange.addEventListener('input', () => {
    auto = false;
    autoBtn.classList.remove('active');
    renderer?.update({ stageDeg: Number(stageRange.value) });
    stageValue.textContent = `${Math.round(Number(stageRange.value))}°`;
  });
  twoVRange.addEventListener('input', () => {
    const value = Number(twoVRange.value);
    renderer?.update({ twoVDeg: value, opticKind: 2 });
    twoVValue.textContent = `${value}°`;
    twoVPill.textContent = `2V ≈ ${value}°`;
    kindPill.textContent = '二轴晶双曲线';
  });
  birefRange.addEventListener('input', () => {
    const value = Number(birefRange.value);
    renderer?.update({ birefringence: value });
    birefValue.textContent = value.toFixed(3);
  });
  autoBtn.addEventListener('click', () => {
    auto = !auto;
    autoBtn.classList.toggle('active', auto);
  });
  root.querySelector('#cono0')?.addEventListener('click', () => {
    auto = false;
    stageRange.value = '0';
    stageValue.textContent = '0°';
    renderer?.update({ stageDeg: 0 });
  });
  root.querySelector('#cono45')?.addEventListener('click', () => {
    auto = false;
    stageRange.value = '45';
    stageValue.textContent = '45°';
    renderer?.update({ stageDeg: 45 });
  });

  applyPreset(initialMineral);
  function tick(now: number): void {
    const dt = Math.min(50, now - last);
    last = now;
    if (renderer) {
      if (auto) {
        const stage = (renderer.state.stageDeg + dt * 0.018) % 360;
        renderer.update({ stageDeg: stage });
        stageRange.value = String(Math.round(stage));
        stageValue.textContent = `${Math.round(stage)}°`;
      }
      renderer.render(now);
    }
    raf = requestAnimationFrame(tick);
  }
  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    renderer?.dispose();
  };
}
