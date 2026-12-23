'use strict';

// 视图形态标记：mode=sidepanel（右侧停靠）/ mode=window（左侧停靠）；无参数=默认弹窗
// 必须在文件最顶部立即执行，确保停靠模式样式在首次绘制前生效（无闪烁）
// 注意：MV3 的 CSP 禁止内联脚本，此逻辑必须放在外部 .js 中，不能写进 popup.html
(function () {
  try {
    var m = new URLSearchParams(location.search).get('mode');
    if (m === 'sidepanel') document.documentElement.classList.add('view-sidepanel');
    else if (m === 'window') document.documentElement.classList.add('view-window');
  } catch (e) {}
})();

// 已打开链接的缓存：保留 1 天（24 小时）
const CACHE_KEY = 'openedLinksCache';
const DAY_MS = 24 * 60 * 60 * 1000;

const state = {
  windows: [],          // chrome.windows 列表（含 populate 的 tabs）
  tabs: [],             // 当前所选窗口的标签页
  currentWindowId: null,// 打开弹窗前的当前窗口（用于标注「· 当前」）
  selectedWindowId: null,
  selectedTabId: null,
  links: [],            // 当前提取到的链接 [{ href, text }]
  matched: 0,           // 匹配到的标签数量（指定标签模式下）
  tagUsed: false,       // 本次提取是否使用了标签限定
  checked: new Set(),   // 被勾选的 href
  opened: {}            // 已打开缓存 { href: timestamp }
};

// ============ SVG 图标 ============
const ICON_PATHS = {
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  page: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M7 4v5"/>',
  folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z"/>',
  success: '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="m8 12 3 3 5-6" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
};

function icon(name, size = 16) {
  const p = ICON_PATHS[name] || '';
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

// ============ 显示模式 ============
const MODE_KEY = 'displayMode';
const DEFAULT_MODE = 'popup';

async function getDisplayMode() {
  try {
    const data = await chrome.storage.local.get(MODE_KEY);
    return data[MODE_KEY] || DEFAULT_MODE;
  } catch (e) {
    return DEFAULT_MODE;
  }
}

async function renderDisplayMode() {
  const mode = await getDisplayMode();
  document.querySelectorAll('.mode-item').forEach(btn => {
    const active = btn.dataset.mode === mode;
    const check = btn.querySelector('.menu-check');
    if (check) check.hidden = !active;
    btn.classList.toggle('is-active', active);
  });
}

async function setDisplayMode(mode) {
  try {
    await chrome.storage.local.set({ [MODE_KEY]: mode });
  } catch (e) { /* ignore */ }
  renderDisplayMode();
  // 通知后台：之后点工具栏图标按新模式打开
  try {
    chrome.runtime.sendMessage({ type: 'displayModeChanged', mode });
  } catch (e) { /* ignore */ }
  // 当前点击就是用户手势，立即打开对应形态（点了立刻有反应）
  openDisplayModeNow(mode);
}

// 取真正的浏览器主窗口
// 注意：getLastFocused 的 windowTypes 参数在 Chrome 116+ 已废弃被忽略，
// 会返回最近聚焦的停靠窗口自身（popup 类型），必须用 getAll 过滤 type==='normal'
function withActiveBrowserWindow(cb) {
  try {
    chrome.windows.getAll({ windowTypes: ['normal'] }, wins => {
      const list = (wins || []).filter(w => w.type === 'normal');
      if (!list.length) return cb(null);
      cb(list.find(w => w.focused) || list[0]);
    });
  } catch (e) { cb(null); }
}

// 当前页面所处的视图形态（由顶部注入的 html class 判断）
function currentViewMode() {
  const c = document.documentElement.classList;
  if (c.contains('view-sidepanel')) return 'sidepanel';
  if (c.contains('view-window')) return 'leftwindow';
  return 'popup';
}

// 关闭当前已打开的视图形态（切换前/后调用，避免新旧形态并存）
function closeCurrentView() {
  const from = currentViewMode();
  try {
    if (from === 'sidepanel') {
      withActiveBrowserWindow(bw => {
        if (bw && chrome.sidePanel && chrome.sidePanel.close) {
          chrome.sidePanel.close({ windowId: bw.id });
        }
      });
    } else if (from === 'leftwindow' || from === 'popup') {
      // 独立窗口与默认弹窗都可以 window.close()
      window.close();
    }
  } catch (e) { console.error('closeCurrentView failed', e); }
}

// 立即打开指定形态（在点击手势内调用，避免经 sendMessage 丢手势）
function openDisplayModeNow(mode) {
  const from = currentViewMode();
  if (from === mode) return; // 同模式无需操作
  try {
    if (mode === 'popup') {
      // 只关闭当前停靠形态；浏览器窗口恢复由 background 监听窗口关闭统一处理
      closeCurrentView();
      return;
    }
    if (mode === 'sidepanel') {
      withActiveBrowserWindow(bw => {
        if (bw && chrome.sidePanel && chrome.sidePanel.open) {
          try { chrome.sidePanel.open({ windowId: bw.id }); } catch (e) { console.error(e); }
        }
        closeCurrentView();
      });
      return;
    }
    if (mode === 'leftwindow') {
      const DOCK_W = 400;
      // 创建停靠窗口；让位与恢复由新窗口加载时的 applyWindowMode 统一处理
      chrome.windows.create({
        url: 'popup.html?mode=window',
        type: 'popup',
        left: 0,
        top: 0,
        width: DOCK_W,
        height: Math.round(window.screen.availHeight),
        focused: true,
      }, () => closeCurrentView());
    }
  } catch (e) {
    console.error('openDisplayModeNow failed', e);
  }
}

// 左侧停靠：独立窗口加载时，把自身贴到屏幕左边缘，并给浏览器窗口让位；
// 关闭时由 background 监听 windows.onRemoved 恢复浏览器窗口（页面卸载时异步调用不可靠）
function applyWindowMode() {
  try {
    if (new URLSearchParams(location.search).get('mode') !== 'window') return;
    if (!chrome.windows || typeof chrome.windows.getCurrent !== 'function') return;
    const DOCK_W = 400;
    chrome.windows.getCurrent(self => {
      if (!self) return;
      // 1) 自身贴左、占满高度
      chrome.windows.update(self.id, {
        left: 0,
        top: 0,
        width: DOCK_W,
        height: Math.round(window.screen.availHeight)
      });
      // 2) 给浏览器窗口让位
      withActiveBrowserWindow(bw => {
        if (!bw || bw.id === self.id) return;
        (async () => {
          let prev = null;
          try {
            const data = await chrome.storage.local.get('leftDockRestore');
            prev = data && data.leftDockRestore;
          } catch (e) { /* ignore */ }
          if (prev && prev.dockWinId === self.id) return; // 本停靠窗口刷新，已让位过，跳过
          // 最大化/最小化时先还原，拿到 normal 状态下的真实边界再记录
          const dockWith = (win) => {
            const restore = {
              dockWinId: self.id,
              id: win.id,
              state: win.state,
              left: win.left, top: win.top,
              width: win.width, height: win.height
            };
            try { chrome.storage.local.set({ leftDockRestore: restore }); } catch (e) {}
            const newLeft = (win.left || 0) + DOCK_W;
            const newWidth = Math.max((win.width || 800) - DOCK_W, 400);
            if (win.state !== 'normal') {
              chrome.windows.update(win.id, { state: 'normal' }, () => {
                chrome.windows.get(win.id, cur => {
                  chrome.windows.update(win.id, {
                    left: (cur && cur.left != null ? cur.left : win.left || 0) + DOCK_W,
                    width: Math.max((cur && cur.width || win.width || 800) - DOCK_W, 400)
                  });
                });
              });
            } else {
              chrome.windows.update(win.id, { left: newLeft, width: newWidth });
            }
          };
          dockWith(bw);
        })();
      });
    });
  } catch (e) { /* ignore */ }
}

// ============ 初始化 ============
document.addEventListener('DOMContentLoaded', init);

async function init() {
  applyWindowMode();
  setupDropdowns();
  bindEvents();
  await ensureOpenedCache();
  await loadWindows();
  renderLinks(); // 初始空态
}

function bindEvents() {
  document.getElementById('fetchBtn').addEventListener('click', () => fetchLinks());
  document.getElementById('selectAll').addEventListener('change', onSelectAll);
  document.getElementById('copyBtn').addEventListener('click', copyAll);
  document.getElementById('openNewWindowBtn').addEventListener('click', () => openAll(true));
  document.getElementById('openCurrentWindowBtn').addEventListener('click', () => openAll(false));

  // 齿轮菜单
  const gear = document.getElementById('gearBtn');
  const menu = document.getElementById('gearMenu');
  gear.addEventListener('click', e => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    closeAllDropdowns();
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('.gear-wrap')) menu.hidden = true;
  });

  // 显示模式切换
  renderDisplayMode();
  document.querySelectorAll('.mode-item').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      setDisplayMode(btn.dataset.mode);
      menu.hidden = true;
    });
  });

  // 自定义规则（齿轮菜单入口 + 模态框）
  document.getElementById('customRuleBtn').addEventListener('click', e => {
    e.stopPropagation();
    menu.hidden = true;
    openTagModal();
  });
  document.getElementById('tagModalCancel').addEventListener('click', closeTagModal);
  document.getElementById('tagModalOk').addEventListener('click', confirmTagFetch);
  document.querySelector('#tagModal .modal-mask').addEventListener('click', closeTagModal);
  document.getElementById('tagModalInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); confirmTagFetch(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeTagModal(); }
  });

  // 关于插件
  document.getElementById('aboutBtn').addEventListener('click', e => {
    e.stopPropagation();
    menu.hidden = true;
    openAboutModal();
  });
  document.getElementById('aboutClose').addEventListener('click', closeAboutModal);
  document.querySelector('#aboutModal .modal-mask').addEventListener('click', closeAboutModal);
  document.getElementById('clearCacheBtn').addEventListener('click', clearCache);
}

// ============ 关于插件 ============
function openAboutModal() {
  let manifest = {};
  try { manifest = chrome.runtime.getManifest(); } catch (e) { /* ignore */ }
  document.getElementById('aboutName').textContent = manifest.name || '—';
  document.getElementById('aboutVersion').textContent = manifest.version || '—';
  document.getElementById('aboutDesc').textContent = manifest.description || '—';
  document.getElementById('aboutModal').hidden = false;
}
function closeAboutModal() {
  document.getElementById('aboutModal').hidden = true;
}

// ============ 自定义规则（模态框） ============
function openTagModal() {
  const m = document.getElementById('tagModal');
  m.hidden = false;
  const i = document.getElementById('tagModalInput');
  i.value = '';
  setTimeout(() => i.focus(), 0);
}
function closeTagModal() {
  document.getElementById('tagModal').hidden = true;
}
function confirmTagFetch() {
  const val = document.getElementById('tagModalInput').value.trim();
  closeTagModal();
  fetchLinks(val); // 空值等价于提取全部链接
}

// ============ 自定义下拉 ============
function setupDropdowns() {
  document.querySelectorAll('.dropdown-trigger').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const dd = btn.closest('.dropdown');
      const open = dd.classList.contains('open');
      closeAllDropdowns();
      if (!open) dd.classList.add('open');
    });
  });
  document.addEventListener('click', () => closeAllDropdowns());
}

function closeAllDropdowns() {
  document.querySelectorAll('.dropdown.open').forEach(d => d.classList.remove('open'));
}

// ============ 窗口 / 标签页 ============
function windowLabel(w, i) {
  const active = (w.tabs || []).find(t => t.active);
  const title = active ? active.title : '';
  return (
    `窗口 ${i + 1}${w.id === state.currentWindowId ? ' · 当前' : ''}` +
    `${title ? ' — ' + truncate(title, 22) : ''}` +
    `（${(w.tabs || []).length} 个标签页）`
  );
}

function tabLabel(t, i) {
  return `${i + 1}. ${truncate(t.title || t.url || '(无标题)', 30)}${t.active ? ' · 活动' : ''}`;
}

async function loadWindows() {
  try {
    const wins = await chrome.windows.getAll({ populate: true, windowTypes: ['normal'] });
    state.windows = wins || [];

    let currentId = null;
    try {
      const lastFocused = await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
      currentId = lastFocused && lastFocused.id;
    } catch (e) { /* ignore */ }
    if (currentId == null) {
      const f = state.windows.find(w => w.focused);
      if (f) currentId = f.id;
    }
    state.currentWindowId = currentId;

    if (state.windows.length === 0) {
      document.getElementById('windowValue').textContent = '没有可用的窗口';
      document.getElementById('tabValue').textContent = '—';
      state.selectedWindowId = null;
      state.selectedTabId = null;
      toast('没有可用的浏览器窗口');
      return;
    }

    const currentWin = state.windows.find(w => w.id === currentId) || state.windows[0];
    state.selectedWindowId = currentWin.id;
    state.tabs = currentWin.tabs || [];
    const active = state.tabs.find(t => t.active) || state.tabs[0];
    state.selectedTabId = active ? active.id : null;

    renderWindowDropdown();
    renderTabDropdown();
  } catch (e) {
    toast('加载窗口失败：' + (e.message || e));
  }
}

function renderWindowDropdown() {
  const panel = document.getElementById('windowPanel');
  const valueEl = document.getElementById('windowValue');
  panel.innerHTML = '';
  state.windows.forEach((w, i) => {
    const selected = w.id === state.selectedWindowId;
    const item = document.createElement('div');
    item.className = 'dd-item' + (selected ? ' selected' : '');
    item.innerHTML =
      `<span class="dd-item-icon">${icon('monitor', 15)}</span>` +
      `<span class="dd-item-text">${escapeHtml(windowLabel(w, i))}</span>` +
      (selected ? `<span class="dd-check">${icon('check', 15)}</span>` : '');
    item.addEventListener('click', e => { e.stopPropagation(); selectWindow(w.id); });
    panel.appendChild(item);
  });
  const cur = state.windows.find(w => w.id === state.selectedWindowId);
  valueEl.textContent = cur ? windowLabel(cur, state.windows.indexOf(cur)) : '没有可用的窗口';
}

function renderTabDropdown() {
  const panel = document.getElementById('tabPanel');
  const valueEl = document.getElementById('tabValue');
  panel.innerHTML = '';
  if (state.tabs.length === 0) {
    valueEl.textContent = '该窗口没有标签页';
    return;
  }
  state.tabs.forEach((t, i) => {
    const selected = t.id === state.selectedTabId;
    const item = document.createElement('div');
    item.className = 'dd-item' + (selected ? ' selected' : '');
    item.innerHTML =
      `<span class="dd-item-icon">${icon('page', 15)}</span>` +
      `<span class="dd-item-text">${escapeHtml(tabLabel(t, i))}</span>` +
      (selected ? `<span class="dd-check">${icon('check', 15)}</span>` : '');
    item.addEventListener('click', e => { e.stopPropagation(); selectTab(t.id); });
    panel.appendChild(item);
  });
  const cur = state.tabs.find(t => t.id === state.selectedTabId);
  valueEl.textContent = cur ? tabLabel(cur, state.tabs.indexOf(cur)) : '—';
}

function selectWindow(id) {
  state.selectedWindowId = id;
  const win = state.windows.find(w => w.id === id);
  state.tabs = (win && win.tabs) ? win.tabs : [];
  const active = state.tabs.find(t => t.active) || state.tabs[0];
  state.selectedTabId = active ? active.id : null;
  closeAllDropdowns();
  renderWindowDropdown();
  renderTabDropdown();
  resetLinks();
}

function selectTab(id) {
  state.selectedTabId = id;
  closeAllDropdowns();
  renderTabDropdown();
  resetLinks();
}

function resetLinks() {
  state.links = [];
  state.matched = 0;
  state.tagUsed = false;
  state.checked = new Set();
  renderLinks();
}

// ============ 提取链接 ============
// 该函数会被注入到目标页面中执行（运行在页面上下文，必须自包含）
// tagFragment 为空时提取页面全部链接；不为空时只提取「匹配该标签片段的元素」内部及其自身的链接
function extractLinks(tagFragment) {
  const frag = (tagFragment || '').trim();
  const out = [];
  const seen = new Set();

  function openingTag(el) {
    const outer = el.outerHTML || '';
    const idx = outer.indexOf('>');
    return idx >= 0 ? outer.slice(0, idx + 1) : outer;
  }
  function addAnchor(a) {
    const raw = (a.getAttribute && a.getAttribute('href') || '').trim();
    if (!raw) return;
    if (raw.startsWith('javascript:')) return;
    if (raw.startsWith('#')) return;
    const href = a.href;
    if (!href || seen.has(href)) return;
    seen.add(href);
    let text = (a.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) text = a.title || '';
    out.push({ href, text: text.slice(0, 120) });
  }

  let matched = 0;
  if (frag) {
    const all = document.querySelectorAll('*');
    const matchList = [];
    for (const el of all) {
      if (openingTag(el).includes(frag)) matchList.push(el);
    }
    matched = matchList.length;
    const matchSet = new Set(matchList);
    const roots = matchList.filter(el => {
      let p = el.parentElement;
      while (p) { if (matchSet.has(p)) return false; p = p.parentElement; }
      return true;
    });
    for (const r of roots) {
      if (r.tagName === 'A') addAnchor(r);
      r.querySelectorAll('a[href]').forEach(addAnchor);
    }
  } else {
    matched = 1;
    document.querySelectorAll('a[href]').forEach(addAnchor);
  }
  return { links: out, matched };
}

async function fetchLinks(tagFragment = '') {
  if (state.selectedTabId == null) {
    toast('请先选择标签页');
    return;
  }
  tagFragment = typeof tagFragment === 'string' ? tagFragment.trim() : '';
  setBusy(true);
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: state.selectedTabId },
      func: extractLinks,
      args: [tagFragment]
    });
    const res = (results && results[0] && results[0].result) || { links: [], matched: 0 };
    state.links = res.links || [];
    state.matched = res.matched || 0;
    state.tagUsed = !!tagFragment;
    state.checked = new Set(state.links.map(l => l.href));
    await ensureOpenedCache();
    renderLinks();
    if (state.links.length === 0) {
      toast(tagFragment ? '没有匹配到标签或标签内无链接' : '该页面没有可提取的链接');
    } else {
      const skip = state.links.filter(l => isOpened(l.href)).length;
      toast(tagFragment
        ? `已在 ${state.matched} 个标签中找到 ${state.links.length} 个链接${skip ? `，跳过 ${skip} 个已打开` : ''}`
        : `已获取 ${state.links.length} 个链接${skip ? `，跳过 ${skip} 个已打开` : ''}`);
    }
  } catch (e) {
    state.links = [];
    renderLinks();
    toast('提取失败：' + (e.message || e) + '（chrome:// 等受限页面无法注入）');
  } finally {
    setBusy(false);
  }
}

// ============ 渲染链接列表 ============
// 仅显示未打开过的链接；已打开的计入「已跳过」
function getVisibleLinks() {
  return state.links.filter(l => !isOpened(l.href));
}

function getCheckedVisibleLinks() {
  return getVisibleLinks().filter(l => state.checked.has(l.href));
}

function renderLinks() {
  const ul = document.getElementById('linkList');
  const empty = document.getElementById('emptyHint');
  ul.innerHTML = '';

  const filtered = getVisibleLinks();
  const foundCount = state.links.length;
  const skipCount = foundCount - filtered.length;

  document.getElementById('foundCount').textContent = foundCount;
  document.getElementById('skipCount').textContent = skipCount;
  document.getElementById('skipPill').hidden = skipCount <= 0;

  if (filtered.length === 0) {
    empty.hidden = false;
    const t = document.getElementById('emptyTitle');
    const s = document.getElementById('emptySub');
    if (state.links.length === 0) {
      t.textContent = '还没有提取链接';
      s.textContent = '选择窗口与标签页后，点击「获取全部链接」开始；或在右上角菜单使用「自定义规则」按标记提取';
    } else {
      t.textContent = '没有可打开的新链接';
      s.textContent = '这些链接在 1 天内都已打开过，已自动跳过；可在「关于插件」中清除打开记录';
    }
  } else {
    empty.hidden = true;
  }

  filtered.forEach(link => {
    const li = document.createElement('li');
    li.className = 'link-row';

    // 复选框
    const cbWrap = document.createElement('label');
    cbWrap.className = 'check row-check';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = state.checked.has(link.href);
    cb.addEventListener('change', () => {
      if (cb.checked) state.checked.add(link.href);
      else state.checked.delete(link.href);
      updateSelectAllState();
      updateCounts();
    });
    const box = document.createElement('span');
    box.className = 'box';
    box.innerHTML =
      `<svg class="ic-check" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>` +
      `<svg class="ic-dash" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"><path d="M5 12h14"/></svg>`;
    cbWrap.appendChild(cb);
    cbWrap.appendChild(box);

    // favicon + 标题 + URL
    const furl = faviconUrl(link.href);
    const img = document.createElement('img');
    img.className = 'link-favicon';
    img.alt = '';
    if (furl) img.src = furl; else img.style.display = 'none';
    const fb = document.createElement('span');
    fb.className = 'link-favicon-fb';
    fb.innerHTML = icon('globe', 14);
    if (!furl) fb.style.display = 'flex';
    img.addEventListener('error', () => { img.style.display = 'none'; fb.style.display = 'flex'; });

    const main = document.createElement('div');
    main.className = 'link-main';

    const titleEl = document.createElement('div');
    titleEl.className = 'link-title';
    titleEl.textContent = link.text || link.href;
    titleEl.title = link.text || link.href;

    const urlEl = document.createElement('div');
    urlEl.className = 'link-url';
    urlEl.textContent = link.href;
    urlEl.title = link.href;

    main.appendChild(titleEl);
    main.appendChild(urlEl);

    // 右侧：外链打开
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    const openBtn = document.createElement('button');
    openBtn.className = 'icon-btn row-open';
    openBtn.type = 'button';
    openBtn.title = '在新标签页打开';
    openBtn.innerHTML = icon('external', 16);
    openBtn.addEventListener('click', e => { e.stopPropagation(); openOne(link.href); });
    actions.appendChild(openBtn);

    li.appendChild(cbWrap);
    li.appendChild(img);
    li.appendChild(fb);
    li.appendChild(main);
    li.appendChild(actions);

    li.addEventListener('click', e => {
      if (e.target.closest('.row-open')) return;
      cb.checked = !cb.checked;
      cb.dispatchEvent(new Event('change'));
    });

    ul.appendChild(li);
  });

  updateSelectAllState();
  updateCounts();
}

function faviconUrl(href) {
  try {
    const u = new URL(href);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return 'https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(u.hostname);
    }
  } catch (e) { /* ignore */ }
  return '';
}

function onSelectAll(e) {
  const visible = getVisibleLinks();
  if (e.target.checked) visible.forEach(l => state.checked.add(l.href));
  else visible.forEach(l => state.checked.delete(l.href));
  renderLinks();
}

function updateSelectAllState() {
  const sa = document.getElementById('selectAll');
  const visible = getVisibleLinks();
  if (visible.length === 0) {
    sa.checked = false;
    sa.indeterminate = false;
    return;
  }
  const checkedCount = visible.filter(l => state.checked.has(l.href)).length;
  sa.checked = checkedCount === visible.length;
  sa.indeterminate = checkedCount > 0 && checkedCount < visible.length;
}

// ============ 复制 ============
async function copyAll() {
  const items = getCheckedVisibleLinks();
  if (items.length === 0) { toast('没有选中的链接可复制'); return; }
  const text = items.map(l => l.href).join('\n');
  try { await navigator.clipboard.writeText(text); }
  catch { fallbackCopy(text); }
  toast(`已复制 ${items.length} 个链接`);
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch (e) { /* ignore */ }
  document.body.removeChild(ta);
}

// ============ 单个打开 ============
async function openOne(href) {
  try {
    await chrome.tabs.create({ windowId: state.selectedWindowId, url: href, active: false });
    await markOpened([href]);
    renderLinks();
  } catch (e) {
    toast('打开失败：' + (e.message || e));
  }
}

// ============ 批量打开 ============
async function openAll(newWindow) {
  const items = getCheckedVisibleLinks();
  if (items.length === 0) { toast('没有选中的链接'); return; }
  await ensureOpenedCache();

  const toOpen = [];
  const skipped = [];
  items.forEach(l => {
    if (isOpened(l.href)) skipped.push(l.href);
    else toOpen.push(l.href);
  });

  if (toOpen.length === 0) {
    toast(`选中的 ${skipped.length} 个链接都已打开过，已全部跳过`);
    return;
  }

  setBusy(true);
  toast(
    `正在打开 ${toOpen.length} 个链接` +
    (skipped.length ? `（跳过 ${skipped.length} 个已打开）` : '') +
    '…'
  );
  try {
    if (newWindow) {
      const w = await chrome.windows.create({ url: toOpen[0] });
      for (let i = 1; i < toOpen.length; i++) {
        await chrome.tabs.create({ windowId: w.id, url: toOpen[i], active: false });
      }
    } else {
      for (const url of toOpen) {
        await chrome.tabs.create({ windowId: state.selectedWindowId, url, active: false });
      }
    }
    await markOpened(toOpen);
    renderLinks();
    toast(`已在${newWindow ? '新' : '当前'}窗口打开 ${toOpen.length} 个链接${skipped.length ? `，跳过 ${skipped.length} 个已打开` : ''}`);
  } catch (e) {
    toast('打开失败：' + (e.message || e));
  } finally {
    setBusy(false);
  }
}

// ============ 已打开缓存（保留 1 天） ============
async function ensureOpenedCache() {
  let cache = {};
  try {
    const data = await chrome.storage.local.get(CACHE_KEY);
    cache = data[CACHE_KEY] || {};
  } catch (e) { cache = {}; }
  const now = Date.now();
  let changed = false;
  for (const url of Object.keys(cache)) {
    if (now - cache[url] > DAY_MS) { delete cache[url]; changed = true; }
  }
  state.opened = cache;
  if (changed) {
    try { await chrome.storage.local.set({ [CACHE_KEY]: cache }); } catch (e) { /* ignore */ }
  }
  return cache;
}

function isOpened(href) {
  const ts = state.opened[href];
  if (!ts) return false;
  return Date.now() - ts <= DAY_MS;
}

async function markOpened(urls) {
  const now = Date.now();
  const cache = { ...state.opened };
  urls.forEach(u => { cache[u] = now; });
  state.opened = cache;
  try { await chrome.storage.local.set({ [CACHE_KEY]: cache }); } catch (e) { /* ignore */ }
}

async function clearCache() {
  state.opened = {};
  try { await chrome.storage.local.remove(CACHE_KEY); } catch (e) { /* ignore */ }
  renderLinks();
  toast('已清除打开记录');
}

// ============ UI 辅助 ============
function setBusy(busy) {
  ['fetchBtn', 'copyBtn', 'openNewWindowBtn', 'openCurrentWindowBtn']
    .forEach(id => {
      const el = document.getElementById(id);
      if (el) el.disabled = busy;
    });
}

function updateButtonState() {
  const has = getCheckedVisibleLinks().length > 0;
  document.getElementById('copyBtn').disabled = !has;
  document.getElementById('openNewWindowBtn').disabled = !has;
  document.getElementById('openCurrentWindowBtn').disabled = !has;
}

function updateCounts() {
  updateButtonState();
}

function truncate(str, n) {
  str = String(str || '');
  return str.length > n ? str.slice(0, n) + '…' : str;
}

// ============ Toast ============
let toastTimer = null;
function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.className = 'toast';
    t.id = 'toast';
    document.body.appendChild(t);
  }
  t.innerHTML = `<span class="toast-icon">${icon('success', 16)}</span><span>${escapeHtml(msg)}</span>`;
  t.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}
