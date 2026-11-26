import { ROCK_TYPES } from '../data/minerals';
import { appData } from '../state';
import { escapeHtml } from './dom';

export function renderLibraryPage(root: HTMLElement): () => void {
  const rockCards = ROCK_TYPES.filter((r) => r.id !== 'calibration')
    .map(
      (rock) => `
    <article class="card rock-card" style="--rock-color:${rock.color}">
      <div class="rock-en">${escapeHtml(rock.english)}</div>
      <h2>${escapeHtml(rock.name)}</h2>
      <p>${escapeHtml(rock.description)}</p>
      <div><b>结构：</b><span style="color:var(--muted);font-size:13px">${escapeHtml(rock.texture)}</span></div>
      <div class="tag-row">${rock.assemblage.map((m) => `<span class="tag">${escapeHtml(m)}</span>`).join('')}</div>
      <div class="btn-row" style="margin-top:auto">
        <a class="btn primary" href="#/xpl?rock=${rock.id}">看正交偏光</a>
        <a class="btn" href="#/ppl?rock=${rock.id}">单偏光</a>
      </div>
    </article>`
    )
    .join('');

  const sectionCards = appData.sections
    .map((section) => {
      const rock = ROCK_TYPES.find((r) => r.id === section.rockTypeId);
      return `
      <article class="card section-card">
        <div class="section-meta">
          <span class="tag ${section.rockTypeId === 'calibration' ? 'warn' : ''}">${escapeHtml(section.rockName)}</span>
          <span>${section.grains.length} 个程序生成颗粒</span>
          <span>${section.objectiveMagnification}× 物镜</span>
        </div>
        <h3>${escapeHtml(section.name)}</h3>
        <p>${escapeHtml(section.description)}</p>
        <div class="section-meta">
          <span>厚度 ${section.thicknessMm.toFixed(3)} mm</span>
          <span>种子 ${section.seed}</span>
        </div>
        <div class="card-actions">
          <a class="btn small" href="#/ppl?section=${section.id}">单偏光</a>
          <a class="btn small primary" href="#/xpl?section=${section.id}">正交偏光</a>
          <a class="btn small" href="#/practice?section=${section.id}">考这片</a>
        </div>
      </article>`;
    })
    .join('');

  root.innerHTML = `
    <div class="page">
      <div class="page-head">
        <div>
          <div class="eyebrow">Virtual Thin Section Library</div>
          <h1>岩石薄片库</h1>
          <p class="page-desc">按花岗岩、玄武岩、大理岩组织。每片由种子化 Voronoi 颗粒、斑晶多边形、双晶域和独立光性参数生成；题库与每次鉴定成绩保存在浏览器 IndexedDB。</p>
        </div>
        <div class="btn-row">
          <a class="btn good" href="#/practice">随机出一片</a>
          <a class="btn" href="#/stats">成绩统计</a>
        </div>
      </div>

      <div class="grid rock-grid">${rockCards}</div>

      <div class="page-head" style="margin:26px 0 14px">
        <div>
          <h2 style="margin:0;font-size:24px">全部虚拟薄片</h2>
          <p class="page-desc">包含一张光学标定片，用于核对石英 270 nm 一级灰白和方解石 5160 nm 高级白。</p>
        </div>
      </div>
      <div class="grid section-grid">${sectionCards}</div>
    </div>
  `;
  return () => undefined;
}
