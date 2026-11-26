import './styles.css';
import { initAppData, saveStudentName, appData } from './state';
import { renderLibraryPage } from './ui/libraryPage';
import { renderViewerPage } from './ui/viewerPage';
import { renderConoscopyPage } from './ui/conoscopyPage';
import { renderPracticePage } from './ui/practicePage';
import { renderStatsPage } from './ui/statsPage';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('缺少 #app 根节点');

app.innerHTML = `
  <div class="app-shell">
    <header class="topbar">
      <a class="brand" href="#/library">
        <div class="brand-mark">岩</div>
        <div>
          <div class="brand-title">岩光微训</div>
          <div class="brand-sub">岩石薄片偏光显微仿真实训系统</div>
        </div>
      </a>
      <nav class="nav" id="mainNav" aria-label="主导航">
        <a data-route="/library" href="#/library">薄片库</a>
        <a data-route="/ppl" href="#/ppl">单偏光</a>
        <a data-route="/xpl" href="#/xpl">正交偏光</a>
        <a data-route="/cono" href="#/cono">锥光</a>
        <a data-route="/practice" href="#/practice">鉴定练习</a>
        <a data-route="/stats" href="#/stats">成绩统计</a>
      </nav>
      <label class="student-chip">
        学生
        <input id="topStudent" type="text" value="${appData.student.name}" aria-label="学生姓名" />
      </label>
    </header>
    <main id="view"></main>
  </div>
`;

const view = app.querySelector<HTMLElement>('#view')!;
const studentInput = app.querySelector<HTMLInputElement>('#topStudent')!;
studentInput.addEventListener('change', () => saveStudentName(studentInput.value));
studentInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    saveStudentName(studentInput.value);
    studentInput.blur();
  }
});

let cleanup: (() => void) | null = null;
let routeToken = 0;

function currentRoute(): { path: string; query: URLSearchParams } {
  const raw = window.location.hash.replace(/^#/, '') || '/library';
  const [path, search = ''] = raw.split('?');
  return { path: path || '/library', query: new URLSearchParams(search) };
}

function setActiveNav(path: string): void {
  document.querySelectorAll<HTMLAnchorElement>('#mainNav a').forEach((a) => {
    const route = a.dataset.route;
    a.classList.toggle('active', route === path || (path === '/' && route === '/library'));
  });
}

async function route(): Promise<void> {
  const token = ++routeToken;
  const { path, query } = currentRoute();
  setActiveNav(path);
  cleanup?.();
  cleanup = null;
  view.innerHTML = '<div class="loading">正在生成薄片、光谱 LUT 与 IndexedDB 题库…</div>';

  try {
    await initAppData();
    if (token !== routeToken) return;
    view.innerHTML = '';
    switch (path) {
      case '/':
      case '/library':
        cleanup = renderLibraryPage(view);
        break;
      case '/ppl':
        cleanup = renderViewerPage(view, {
          mode: 'ppl',
          sectionId: query.get('section'),
          rockId: query.get('rock')
        });
        break;
      case '/xpl':
        cleanup = renderViewerPage(view, {
          mode: 'xpl',
          sectionId: query.get('section'),
          rockId: query.get('rock')
        });
        break;
      case '/cono':
        cleanup = renderConoscopyPage(view, query);
        break;
      case '/practice':
        cleanup = renderPracticePage(view, query);
        break;
      case '/stats':
        cleanup = renderStatsPage(view);
        break;
      default:
        window.location.hash = '#/library';
    }
  } catch (error) {
    if (token !== routeToken) return;
    console.error(error);
    view.innerHTML = `<div class="page"><div class="error-box">系统初始化失败：${error instanceof Error ? error.message : String(error)}</div></div>`;
  }
}

window.addEventListener('hashchange', () => void route());
if (!window.location.hash) window.location.hash = '#/library';
void route();
