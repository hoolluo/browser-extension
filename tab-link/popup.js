'use strict';

// 已打开链接的缓存：保留 1 天（24 小时）
const CACHE_KEY = 'openedLinksCache';
const DAY_MS = 24 * 60 * 60 * 1000;

const state = {
  windows: [],          // chrome.windows 列表（含 populate 的 tabs）
  tabs: [],             // 当前所选窗口的标签页
  selectedWindowId: null,
  selectedTabId: null,
  links: [],            // 当前提取到的链接 [{ href, text }]
  checked: new Set(),   // 被勾选的 href
  opened: {}            // 已打开缓存 { href: timestamp }
};

// ============ 初始化 ============
document.addEventListener('DOMContentLoaded', init);

async function init() {
  bindEvents();
  createToast();
  await ensureOpenedCache();
  await loadWindows();
  updateButtonState();
}

function bindEvents() {
  document.getElementById('windowSelect').addEventListener('change', onWindowChange);
  document.getElementById('tabSelect').addEventListener('change', onTabChange);
  document.getElementById('fetchBtn').addEventListener('click', fetchLinks);
  document.getElementById('filterInput').addEventListener('input', renderLinks);
  document.getElementById('linkTypeSelect').addEventListener('change', renderLinks);
  document.getElementById('selectAll').addEventListener('change', onSelectAll);
  document.getElementById('copyBtn').addEventListener('click', copyAll);
  document.getElementById('openNewWindowBtn').addEventListener('click', () => openAll(true));
  document.getElementById('openCurrentWindowBtn').addEventListener('click', () => openAll(false));
  document.getElementById('clearCacheBtn').addEventListener('click', clearCache);
}

// ============ 窗口 / 标签页 选择 ============
async function loadWindows() {
  try {
    const wins = await chrome.windows.getAll({ populate: true, windowTypes: ['normal'] });
    state.windows = wins || [];

    // 用 getLastFocused 可靠地获取用户打开弹窗前所在的“当前窗口”
    // （弹窗打开时原窗口可能失焦，直接读 w.focused 不可靠）
    let currentId = null;
    try {
      const lastFocused = await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
      currentId = lastFocused && lastFocused.id;
    } catch (e) { /* ignore */ }
    if (currentId == null) {
      const f = state.windows.find(w => w.focused);
      if (f) currentId = f.id;
    }

    const sel = document.getElementById('windowSelect');
    sel.innerHTML = '';
    if (state.windows.length === 0) {
      const opt = document.createElement('option');
      opt.textContent = '没有可用的窗口';
      sel.appendChild(opt);
      return;
    }
    state.windows.forEach((w, i) => {
      const active = (w.tabs || []).find(t => t.active);
      const title = active ? active.title : '';
      const isCurrent = w.id === currentId;
      const label =
        `窗口 ${i + 1}${isCurrent ? ' · 当前' : ''}` +
        `${title ? ' — ' + truncate(title, 28) : ''}` +
        `（${(w.tabs || []).length} 个标签页）`;
      const opt = document.createElement('option');
      opt.value = w.id;
      opt.textContent = label;
      sel.appendChild(opt);
    });
    // 默认选中当前窗口；不在列表中则兜底选第一个
    const currentWin = state.windows.find(w => w.id === currentId) || state.windows[0];
    sel.value = currentWin.id;
    state.selectedWindowId = currentWin.id;
    loadTabs(currentWin);
  } catch (e) {
    setStatus('加载窗口失败：' + (e.message || e));
  }
}

function onWindowChange(e) {
  const id = Number(e.target.value);
  state.selectedWindowId = id;
  const win = state.windows.find(w => w.id === id);
  if (win) loadTabs(win);
  // 切换窗口后，清空旧标签页提取到的链接，避免误操作
  resetLinks();
}

function loadTabs(win) {
  const tabs = (win && win.tabs) ? win.tabs : [];
  state.tabs = tabs;
  const sel = document.getElementById('tabSelect');
  sel.innerHTML = '';
  if (tabs.length === 0) {
    const opt = document.createElement('option');
    opt.textContent = '该窗口没有标签页';
    sel.appendChild(opt);
    state.selectedTabId = null;
    return;
  }
  tabs.forEach((t, i) => {
    const label =
      `${i + 1}. ${truncate(t.title || t.url || '(无标题)', 46)}` +
      `${t.active ? ' · 活动' : ''}`;
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = label;
    sel.appendChild(opt);
  });
  const active = tabs.find(t => t.active) || tabs[0];
  sel.value = active.id;
  state.selectedTabId = active.id;
}

function onTabChange(e) {
  state.selectedTabId = Number(e.target.value);
  resetLinks();
}

function resetLinks() {
  state.links = [];
  state.checked = new Set();
  renderLinks();
  setStatus('就绪');
}

// ============ 提取链接 ============
// 该函数会被注入到目标页面中执行（运行在页面上下文，必须自包含）
function extractLinks() {
  const out = [];
  const seen = new Set();
  const anchors = document.querySelectorAll('a[href]');
  anchors.forEach(a => {
    const raw = (a.getAttribute('href') || '').trim();
    if (!raw) return;
    if (raw.startsWith('javascript:')) return;
    if (raw.startsWith('#')) return;
    let href = a.href; // 浏览器会自动解析为绝对地址
    if (!href) return;
    if (seen.has(href)) return;
    seen.add(href);
    let text = (a.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) text = a.title || '';
    out.push({ href, text: text.slice(0, 120) });
  });
  return out;
}

async function fetchLinks() {
  if (state.selectedTabId == null) {
    toast('请先选择标签页');
    return;
  }
  setBusy(true);
  setStatus('正在提取链接…');
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: state.selectedTabId },
      func: extractLinks
    });
    const links = (results && results[0] && results[0].result) || [];
    state.links = links;
    // 默认全部勾选
    state.checked = new Set(links.map(l => l.href));
    await ensureOpenedCache();
    renderLinks();
    const visibleCount = getVisibleLinks().length;
    const openedCount = getVisibleLinks().filter(l => isOpened(l.href)).length;
    setStatus(
      `已提取 ${links.length} 个链接，当前显示 ${visibleCount} 个（${typeLabel()}）` +
      (openedCount ? `，其中 ${openedCount} 个已打开过（将跳过）` : '')
    );
    if (links.length === 0) toast('该页面没有可提取的链接');
  } catch (e) {
    state.links = [];
    renderLinks();
    setStatus('提取失败：' + (e.message || e) + '（chrome:// 等受限页面无法注入）');
  } finally {
    setBusy(false);
  }
}

// ============ 渲染链接列表 ============
function renderLinks() {
  const ul = document.getElementById('linkList');
  const empty = document.getElementById('emptyHint');
  ul.innerHTML = '';

  const filtered = getVisibleLinks();

  if (state.links.length === 0) {
    empty.style.display = 'block';
    empty.textContent = '点击「获取链接」以提取当前所选标签页中的链接';
  } else if (filtered.length === 0) {
    empty.style.display = 'block';
    empty.textContent = '没有匹配过滤条件的链接';
  } else {
    empty.style.display = 'none';
  }

  filtered.forEach(link => {
    const opened = isOpened(link.href);

    const li = document.createElement('li');
    if (opened) li.classList.add('opened');

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = state.checked.has(link.href);
    cb.addEventListener('change', () => {
      if (cb.checked) state.checked.add(link.href);
      else state.checked.delete(link.href);
      updateSelectAllState();
    });

    const info = document.createElement('div');
    info.className = 'link-info';

    const hrefEl = document.createElement('div');
    hrefEl.className = 'link-href';
    hrefEl.textContent = link.href;
    if (opened) {
      const tag = document.createElement('span');
      tag.className = 'link-tag';
      tag.textContent = '已打开';
      hrefEl.appendChild(tag);
    }

    const textEl = document.createElement('div');
    textEl.className = 'link-text';
    textEl.textContent = link.text || '(无文本)';

    info.appendChild(hrefEl);
    info.appendChild(textEl);
    li.appendChild(cb);
    li.appendChild(info);

    // 点击行也能切换勾选（点击复选框本身时不重复触发）
    li.addEventListener('click', e => {
      if (e.target.tagName !== 'INPUT') {
        cb.checked = !cb.checked;
        cb.dispatchEvent(new Event('change'));
      }
    });

    ul.appendChild(li);
  });

  updateSelectAllState();
  updateButtonState();
}

function getKeyword() {
  return document.getElementById('filterInput').value.trim().toLowerCase();
}

function getType() {
  return document.getElementById('linkTypeSelect').value; // 'view' | 'magnet' | 'all'
}

function typeLabel() {
  const t = getType();
  if (t === 'view') return '仅详情页';
  if (t === 'magnet') return '仅磁力/种子';
  return '全部链接';
}

// 按链接类型筛选：详情页（href 含 /view/）、磁力/种子、全部
function matchesType(link) {
  const type = getType();
  const href = link.href.toLowerCase();
  if (type === 'view') return href.includes('/view/');
  if (type === 'magnet') return href.startsWith('magnet:') || href.includes('.torrent');
  return true;
}

function getVisibleLinks() {
  const kw = getKeyword();
  return state.links.filter(l => {
    if (!matchesType(l)) return false;
    if (kw && !(l.href.toLowerCase().includes(kw) || (l.text || '').toLowerCase().includes(kw))) {
      return false;
    }
    return true;
  });
}

function getCheckedVisibleLinks() {
  return getVisibleLinks().filter(l => state.checked.has(l.href));
}

function onSelectAll(e) {
  const visible = getVisibleLinks();
  if (e.target.checked) {
    visible.forEach(l => state.checked.add(l.href));
  } else {
    visible.forEach(l => state.checked.delete(l.href));
  }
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

// ============ 一键复制 ============
async function copyAll() {
  const items = getCheckedVisibleLinks();
  if (items.length === 0) {
    toast('没有选中的链接可复制');
    return;
  }
  const text = items.map(l => l.href).join('\n');
  try {
    await navigator.clipboard.writeText(text);
    toast(`已复制 ${items.length} 个链接`);
  } catch {
    fallbackCopy(text);
    toast(`已复制 ${items.length} 个链接`);
  }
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

// ============ 批量打开 ============
async function openAll(newWindow) {
  const items = getCheckedVisibleLinks();
  if (items.length === 0) {
    toast('没有选中的链接');
    return;
  }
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
  setStatus(
    `正在打开 ${toOpen.length} 个链接` +
    (skipped.length ? `（跳过 ${skipped.length} 个已打开）` : '') +
    '…'
  );
  try {
    if (newWindow) {
      // 第一个链接用于创建新窗口
      const w = await chrome.windows.create({ url: toOpen[0] });
      for (let i = 1; i < toOpen.length; i++) {
        await chrome.tabs.create({ windowId: w.id, url: toOpen[i], active: false });
      }
    } else {
      const windowId = state.selectedWindowId;
      for (const url of toOpen) {
        await chrome.tabs.create({ windowId, url, active: false });
      }
    }
    await markOpened(toOpen);
    renderLinks();
    toast(
      `已打开 ${toOpen.length} 个链接` +
      (skipped.length ? `，跳过 ${skipped.length} 个已打开` : '')
    );
    setStatus(`完成：已打开 ${toOpen.length} 个链接`);
  } catch (e) {
    setStatus('打开失败：' + (e.message || e));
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
  } catch (e) {
    cache = {};
  }
  // 清理超过 1 天的记录
  const now = Date.now();
  let changed = false;
  for (const url of Object.keys(cache)) {
    if (now - cache[url] > DAY_MS) {
      delete cache[url];
      changed = true;
    }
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
  try {
    await chrome.storage.local.set({ [CACHE_KEY]: cache });
  } catch (e) { /* ignore */ }
}

async function clearCache() {
  state.opened = {};
  try {
    await chrome.storage.local.remove(CACHE_KEY);
  } catch (e) { /* ignore */ }
  renderLinks();
  toast('已清除打开记录');
}

// ============ UI 辅助 ============
function setStatus(text) {
  document.getElementById('status').textContent = text;
}

function setBusy(busy) {
  ['fetchBtn', 'copyBtn', 'openNewWindowBtn', 'openCurrentWindowBtn', 'clearCacheBtn']
    .forEach(id => {
      const el = document.getElementById(id);
      if (el) el.disabled = busy;
    });
}

function updateButtonState() {
  const hasChecked = getCheckedVisibleLinks().length > 0;
  document.getElementById('copyBtn').disabled = !hasChecked;
  document.getElementById('openNewWindowBtn').disabled = !hasChecked;
  document.getElementById('openCurrentWindowBtn').disabled = !hasChecked;
}

function truncate(str, n) {
  str = String(str || '');
  return str.length > n ? str.slice(0, n) + '…' : str;
}

function createToast() {
  const t = document.createElement('div');
  t.className = 'toast';
  t.id = 'toast';
  document.body.appendChild(t);
}

let toastTimer = null;
function toast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}
