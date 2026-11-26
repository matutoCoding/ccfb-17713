import { MINERAL_MAP, ROCK_TYPES } from '../data/minerals';
import { findGrainAt } from '../data/sections';
import { accessoryEffect, effectiveBirefringence, levyColorName, nextExtinctionDeg, orderNumber, retardationNm } from '../lib/optics';
import { appData, getSection } from '../state';
import { SectionRenderer } from '../gl/renderer';
import type { AccessoryId, Grain, ThinSection } from '../types';
import { escapeHtml, must } from './dom';

interface ViewerOptions {
  mode: 'ppl' | 'xpl';
  sectionId?: string | null;
  rockId?: string | null;
  practiceTargetId?: string;
  onPickGrain?: (grain: Grain) => void;
  embedded?: boolean;
}

export function renderViewerPage(root: HTMLElement, options: ViewerOptions): () => void {
  const resolvedSection =
    (options.sectionId ? getSection(options.sectionId) : undefined) ??
    appData.sections.find((s) => s.rockTypeId === options.rockId) ??
    getSection();
  if (!resolvedSection) {
    root.innerHTML = '<div class="page"><div class="error-box">没有找到薄片数据。</div></div>';
    return () => undefined;
  }
  const section: ThinSection = resolvedSection;

  root.innerHTML = viewerHtml(section, options);
  const canvas = must(root.querySelector<HTMLCanvasElement>('#scopeCanvas'));
  const stage = must(root.querySelector<HTMLElement>('.scope-stage'));
  let renderer: SectionRenderer | null = null;
  let initError = '';
  try {
    renderer = new SectionRenderer(canvas);
    renderer.setSection(section);
    if (import.meta.env.DEV) {
      (window as unknown as { __sectionRenderer?: SectionRenderer }).__sectionRenderer = renderer;
    }
    renderer.update({
      mode: options.mode,
      stageDeg: section.rockTypeId === 'calibration' ? 45 : 28,
      highlightId: options.practiceTargetId ? Number(options.practiceTargetId.replace('grain-', '')) : -1
    });
  } catch (error) {
    initError = error instanceof Error ? error.message : String(error);
    const host = must(root.querySelector('.scope-stage'));
    host.insertAdjacentHTML(
      'beforeend',
      `<div class="error-box" style="position:absolute;inset:18px;z-index:9;overflow:auto">WebGL2 初始化失败：${escapeHtml(initError)}<br>请使用最新版 Chrome/Edge，并确认浏览器开启硬件加速。</div>`
    );
  }

  let selectedGrain: Grain | undefined =
    section.grains.find((g) => g.id === options.practiceTargetId) ??
    section.grains.find((g) => g.diagnostic) ??
    section.grains[0];
  let autoRotate = false;
  let raf = 0;
  let last = performance.now();
  let lastPanelUpdate = 0;
  let labelsVisible = false;
  let selectedMarker: HTMLDivElement | null = null;
  const labelElements = new Map<string, HTMLDivElement>();

  const stageInput = root.querySelector<HTMLInputElement>('#stageRange')!;
  const stageOutput = root.querySelector<HTMLOutputElement>('#stageValue')!;
  const autoBtn = root.querySelector<HTMLButtonElement>('#autoRotateBtn')!;
  const wedgeRow = root.querySelector<HTMLElement>('#wedgeRow');
  const wedgeInput = root.querySelector<HTMLInputElement>('#wedgeRange');
  const wedgeValue = root.querySelector<HTMLOutputElement>('#wedgeValue');
  const accessoryReadout = root.querySelector<HTMLElement>('#accessoryReadout');
  const grainPanel = root.querySelector<HTMLElement>('#grainPanel')!;
  const markerLayer = root.querySelector<HTMLElement>('#markerLayer')!;
  const labelsBtn = root.querySelector<HTMLButtonElement>('#labelsBtn');
  const labelsLayer = root.querySelector<HTMLElement>('#allLabels');

  function syncControlsFromState(): void {
    if (!renderer) return;
    stageInput.value = String(Math.round(renderer.state.stageDeg * 10) / 10);
    stageOutput.textContent = `${Math.round(renderer.state.stageDeg)}°`;
    if (wedgeValue && wedgeInput) wedgeValue.textContent = `${Math.round(Number(wedgeInput.value))} nm`;
  }

  function renderGrainPanel(): void {
    if (!selectedGrain) {
      grainPanel.innerHTML = '<div class="empty">点击视域中的颗粒，查看晶系、折射率、双折射率、消光位和鉴定解释。</div>';
      return;
    }
    const mineral = MINERAL_MAP.get(selectedGrain.mineralId)!;
    const delta = effectiveBirefringence(selectedGrain);
    const r = retardationNm(selectedGrain, section.thicknessMm);
    const ext = nextExtinctionDeg(selectedGrain);
    const twinExtA = nextExtinctionDeg(selectedGrain, -1);
    const twinExtB = nextExtinctionDeg(selectedGrain, 1);
    grainPanel.innerHTML = `
      <div>
        <div class="eyebrow">${escapeHtml(mineral.english)}</div>
        <h2 style="margin:4px 0 2px;font-size:24px">${escapeHtml(mineral.name)}</h2>
        <div class="mini-formula">${escapeHtml(mineral.formula)}</div>
      </div>
      <dl class="info-grid">
        <dt>晶系</dt><dd>${escapeHtml(mineral.crystalSystem)}</dd>
        <dt>光性</dt><dd>${mineral.opticClass === 'isotropic' ? '均质体' : mineral.opticClass === 'uniaxial' ? `一轴晶${mineral.opticSign === 'positive' ? '正光性' : '负光性'}` : `二轴晶${mineral.opticSign === 'positive' ? '正光性' : '负光性'}，2V≈${mineral.twoVDeg}°`}</dd>
        <dt>折射率</dt><dd>${mineral.refractiveIndices.map((n) => n.toFixed(3)).join(' / ')}</dd>
        <dt>双折射率</dt><dd>Δn = ${mineral.birefringence.toFixed(3)}；当前切面有效 ${delta.toFixed(4)}</dd>
        <dt>光轴方向</dt><dd>与镜轴夹角 θ=${selectedGrain.opticAxisThetaDeg.toFixed(1)}°，方位角 φ=${selectedGrain.opticAxisPhiDeg.toFixed(1)}°</dd>
        <dt>吸收/多色性</dt><dd>${mineral.pleochroism}；X 方向透射 RGB(${mineral.absorption.x.map((v) => v.toFixed(2)).join(', ')})</dd>
        <dt>解理</dt><dd>${escapeHtml(mineral.cleavage)}</dd>
        <dt>消光</dt><dd>${escapeHtml(mineral.extinction)}；参考消光位约 ${ext.toFixed(1)}°（载物台读数模 90°）</dd>
        ${selectedGrain.twin.mode !== 'none' ? `<dt>双晶</dt><dd>${escapeHtml(mineral.twins ?? '可见双晶')}；两半约在 ${twinExtA.toFixed(1)}° / ${twinExtB.toFixed(1)}° 交替消光</dd>` : ''}
        <dt>突起</dt><dd>${escapeHtml(mineral.relief)}，${escapeHtml(mineral.hardness)}</dd>
      </dl>
      <div class="optical-readout">
        <div class="readout"><span>本切面 R</span><b>${Math.round(r)} nm</b><span>${orderNumber(r)} · ${levyColorName(r)}</span></div>
        <div class="readout"><span>标准最大 R</span><b>${Math.round(section.thicknessMm * 1e6 * mineral.birefringence)} nm</b><span>d=${section.thicknessMm.toFixed(3)} mm</span></div>
      </div>
      <div class="explanation">${escapeHtml(mineral.explanation)}</div>
      <div class="tag-row">${mineral.clues.map((c) => `<span class="tag">${escapeHtml(c)}</span>`).join('')}</div>
    `;
  }

  function updateAccessoryReadout(): void {
    if (!accessoryReadout || !renderer || !selectedGrain) return;
    if (renderer.state.accessory === 'none') {
      accessoryReadout.innerHTML = '<span class="tag">未插试板</span>';
      return;
    }
    const effect = accessoryEffect(selectedGrain, renderer.state.stageDeg, renderer.state.accessoryAngleDeg);
    const accR = renderer.state.accessory === 'gypsum' ? 550 : renderer.state.wedgeRNm;
    const sampleR = retardationNm(selectedGrain, section.thicknessMm);
    const approximateR = Math.max(0, sampleR + effect.relation * accR);
    const direction = effect.add
      ? '<span class="tag good">同名轴平行：R 增加，干涉色级序升高</span>'
      : effect.subtract
        ? '<span class="tag warn">异名轴平行：R 抵消，级序降低；石英楔可找黑带补偿位</span>'
        : '<span class="tag">试板轴与颗粒光轴约 45°，请转到明亮比较位观察</span>';
    accessoryReadout.innerHTML = `
      ${direction}
      <div class="optical-readout" style="margin-top:9px">
        <div class="readout"><span>样品 R</span><b>${Math.round(sampleR)}</b></div>
        <div class="readout"><span>叠加后约 R</span><b>${Math.round(approximateR)}</b><span>${levyColorName(approximateR)}</span></div>
      </div>`;
  }

  function setSelected(grain: Grain | undefined, fromClick = false): void {
    selectedGrain = grain;
    if (renderer) renderer.update({ highlightId: grain ? grain.numericId : -1 });
    renderGrainPanel();
    updateAccessoryReadout();
    markerLayer.innerHTML = '';
    selectedMarker = null;
    if (grain) {
      const marker = document.createElement('div');
      marker.className = `grain-marker ${options.practiceTargetId === grain.id ? 'target' : ''}`;
      marker.textContent =
        options.practiceTargetId === grain.id
          ? '目标颗粒'
          : MINERAL_MAP.get(grain.mineralId)?.name ?? grain.id;
      markerLayer.appendChild(marker);
      selectedMarker = marker;
    }
    if (fromClick && grain && options.onPickGrain) options.onPickGrain(grain);
  }

  function buildAllLabels(): void {
    if (!labelsLayer) return;
    labelsLayer.innerHTML = '';
    labelElements.clear();
    if (!labelsVisible) return;
    for (const grain of section.grains) {
      if (!grain.diagnostic && section.grains.length > 100) continue;
      const el = document.createElement('div');
      el.className = 'grain-marker';
      el.textContent = MINERAL_MAP.get(grain.mineralId)?.name ?? grain.mineralId;
      labelsLayer.appendChild(el);
      labelElements.set(grain.id, el);
    }
  }

  function updateMarkers(): void {
    if (!renderer) return;
    const rect = stage.getBoundingClientRect();
    const place = (id: string, grain: Grain) => {
      const el = labelElements.get(id);
      if (!el) return;
      const p = renderer!.worldToClient(grain.center[0], grain.center[1]);
      if (!p) return;
      el.style.left = `${p.x - rect.left}px`;
      el.style.top = `${p.y - rect.top}px`;
      el.style.display = p.x < rect.left - 40 || p.x > rect.right + 40 ? 'none' : 'block';
    };
    if (selectedGrain && selectedMarker) {
      const p = renderer.worldToClient(selectedGrain.center[0], selectedGrain.center[1]);
      if (p) {
        selectedMarker.style.left = `${p.x - rect.left}px`;
        selectedMarker.style.top = `${p.y - rect.top}px`;
      }
    }
    if (labelsVisible) for (const grain of section.grains) place(grain.id, grain);
  }

  canvas.addEventListener('click', (event) => {
    if (!renderer) return;
    const world = renderer.screenToWorld(event.clientX, event.clientY);
    if (!world) return;
    const grain = findGrainAt(section, world[0], world[1]);
    if (grain) setSelected(grain, true);
  });

  const sectionSelect = root.querySelector<HTMLSelectElement>('#sectionSelect');
  sectionSelect?.addEventListener('change', () => {
    const route = options.mode === 'ppl' ? '/ppl?section=' : '/xpl?section=';
    window.location.hash = `#${route}${sectionSelect.value}`;
  });

  stageInput.addEventListener('input', () => {
    autoRotate = false;
    autoBtn.classList.remove('active');
    renderer?.update({ stageDeg: Number(stageInput.value) });
    syncControlsFromState();
    updateAccessoryReadout();
  });

  autoBtn.addEventListener('click', () => {
    autoRotate = !autoRotate;
    autoBtn.classList.toggle('active', autoRotate);
  });

  root.querySelector('#stage45Btn')?.addEventListener('click', () => {
    autoRotate = false;
    renderer?.update({ stageDeg: 45 });
    syncControlsFromState();
    updateAccessoryReadout();
  });
  root.querySelector('#extinctionBtn')?.addEventListener('click', () => {
    if (!selectedGrain || !renderer) return;
    autoRotate = false;
    renderer.update({ stageDeg: nextExtinctionDeg(selectedGrain) });
    syncControlsFromState();
    updateAccessoryReadout();
  });

  root.querySelectorAll<HTMLButtonElement>('[data-accessory]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const accessory = btn.dataset.accessory as AccessoryId;
      root.querySelectorAll('[data-accessory]').forEach((b) => b.classList.toggle('active', b === btn));
      wedgeRow?.style.setProperty('display', accessory === 'wedge' ? 'block' : 'none');
      renderer?.update({ accessory });
      updateAccessoryReadout();
    });
  });

  wedgeInput?.addEventListener('input', () => {
    renderer?.update({ wedgeRNm: Number(wedgeInput.value) });
    syncControlsFromState();
    updateAccessoryReadout();
  });

  root.querySelectorAll<HTMLButtonElement>('[data-accessory-angle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const angle = Number(btn.dataset.accessoryAngle);
      root.querySelectorAll('[data-accessory-angle]').forEach((b) => b.classList.toggle('active', b === btn));
      renderer?.update({ accessoryAngleDeg: angle });
      updateAccessoryReadout();
    });
  });

  root.querySelector<HTMLInputElement>('#boundaryToggle')?.addEventListener('change', (e) => {
    renderer?.update({ showBoundaries: (e.target as HTMLInputElement).checked });
  });

  labelsBtn?.addEventListener('click', () => {
    labelsVisible = !labelsVisible;
    labelsBtn.classList.toggle('active', labelsVisible);
    labelsBtn.textContent = labelsVisible ? '隐藏矿物标注' : '显示矿物标注';
    buildAllLabels();
  });

  function tick(now: number): void {
    const dt = Math.min(50, now - last);
    last = now;
    if (renderer) {
      if (autoRotate) {
        let stage = (renderer.state.stageDeg + dt * 0.018) % 360;
        renderer.update({ stageDeg: stage });
        stageInput.value = String(Math.round(stage));
        stageOutput.textContent = `${Math.round(stage)}°`;
      }
      renderer.render(now);
      updateMarkers();
      if (now - lastPanelUpdate > 140) {
        lastPanelUpdate = now;
        updateAccessoryReadout();
      }
    }
    raf = requestAnimationFrame(tick);
  }

  setSelected(selectedGrain);
  syncControlsFromState();
  raf = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(raf);
    renderer?.dispose();
    labelElements.clear();
  };
}

function viewerHtml(section: ThinSection, options: ViewerOptions): string {
  const mode = options.mode;
  const sectionOptions = appData.sections
    .filter((s) => s.id === section.id || true)
    .map((s) => `<option value="${s.id}" ${s.id === section.id ? 'selected' : ''}>${s.rockName} · ${s.name}</option>`)
    .join('');
  const rock = ROCK_TYPES.find((r) => r.id === section.rockTypeId);
  return `
  <div class="page">
    <div class="page-head">
      <div>
        <div class="eyebrow">${mode === 'ppl' ? 'Plane Polarized Light' : 'Crossed Polars / Conoscopy'}</div>
        <h1>${mode === 'ppl' ? '单偏光观察' : '正交偏光与试板'}</h1>
        <p class="page-desc">${escapeHtml(section.name)} · ${escapeHtml(section.description)} 标准厚度 ${section.thicknessMm.toFixed(3)} mm。拖动载物台角度，观察颜色、多色性、消光位和双晶交替消光。</p>
      </div>
      <div class="btn-row">
        <a class="btn ${mode === 'ppl' ? 'active' : ''}" href="#/ppl?section=${section.id}">单偏光</a>
        <a class="btn ${mode === 'xpl' ? 'active' : ''}" href="#/xpl?section=${section.id}">正交偏光</a>
        <a class="btn" href="#/cono?mineral=calcite">锥光</a>
      </div>
    </div>

    <div class="lab-grid">
      <div class="scope-card">
        <div class="scope-stage">
          <canvas id="scopeCanvas" aria-label="偏光显微镜视域"></canvas>
          <div class="scope-hud">
            <span class="hud-pill">${mode === 'ppl' ? 'PPL 单偏光' : 'XPL 正交偏光'}</span>
            <span class="hud-pill">${escapeHtml(rock?.name ?? section.rockName)}</span>
            <span class="hud-pill">${section.grains.length} 颗粒</span>
          </div>
          <div class="marker-layer" id="markerLayer"></div>
          <div class="marker-layer" id="allLabels" style="pointer-events:none"></div>
          <div class="scope-corner">WebGL2 · 光谱积分 · 1080p 自适应 DPR</div>
        </div>
      </div>

      <aside class="panel">
        <section class="card control-card">
          <h3>薄片与载物台</h3>
          <div class="control-group">
            <label class="control-label" for="sectionSelect"><span>薄片库</span></label>
            <select id="sectionSelect">${sectionOptions}</select>
          </div>
          <div class="control-group">
            <label class="control-label" for="stageRange"><span>载物台转角</span><output id="stageValue">28°</output></label>
            <input id="stageRange" type="range" min="0" max="360" step="0.1" value="28" />
          </div>
          <div class="btn-row">
            <button class="btn small" id="autoRotateBtn">自动旋转</button>
            <button class="btn small" id="stage45Btn">转到 45°</button>
            <button class="btn small" id="extinctionBtn">颗粒消光位</button>
            <button class="btn small" id="labelsBtn">显示矿物标注</button>
          </div>
          <label class="switch-row"><span>颗粒边界</span><input id="boundaryToggle" type="checkbox" checked /></label>
        </section>

        ${
          mode === 'xpl'
            ? `<section class="card control-card">
          <h3>正交偏光与试板</h3>
          <div class="control-group">
            <div class="segmented">
              <button class="btn active" data-accessory="none">不插试板</button>
              <button class="btn" data-accessory="gypsum">石膏试板</button>
              <button class="btn" data-accessory="wedge">石英楔</button>
            </div>
          </div>
          <div class="control-group" id="wedgeRow" style="display:none">
            <label class="control-label" for="wedgeRange"><span>石英楔光程差</span><output id="wedgeValue">270 nm</output></label>
            <input id="wedgeRange" type="range" min="0" max="1600" step="5" value="270" />
          </div>
          <div class="control-group">
            <div class="segmented">
              <button class="btn active" data-accessory-angle="45">试板慢轴 +45°</button>
              <button class="btn" data-accessory-angle="-45">翻转 −45°</button>
            </div>
          </div>
          <div id="accessoryReadout"></div>
          <div class="explanation" style="margin-top:10px">
            标准校验：石英 Δn≈0.009，R≈270 nm，为一级灰白；方解石 Δn≈0.172，R≈5160 nm，为高级白。可在薄片库打开“光学标定片”。
          </div>
        </section>`
            : `<section class="card control-card">
          <h3>单偏光观察要点</h3>
          <p class="page-desc" style="font-size:13.5px">转动载物台时，含色矿物在两个振动方向间改变吸收强度，形成多色性；黑云母、角闪石最明显。无色矿物主要观察突起、解理和裂纹。</p>
          <a class="btn primary" href="#/xpl?section=${section.id}">切换到正交偏光</a>
        </section>`
        }

        <section class="card control-card">
          <h3>颗粒光学参数</h3>
          <div id="grainPanel"></div>
        </section>
      </aside>
    </div>
  </div>`;
}
