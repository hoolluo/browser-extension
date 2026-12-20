'use strict';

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
  opened: {},           // 已打开缓存 { href: timestamp }
  expandAll: true       // 链接 URL 是否展开显示（默认展开，对齐设计图）
};

// ============ SVG 图标 ============
const ICON_PATHS = {
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  page: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M7 4v5"/>',
  folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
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

// ============ 初始化 ============
document.addEventListener('DOMContentLoaded', init);

async function init() {
  setupDropdowns();
  bindEvents();
  applyExpandState();
  await ensureOpenedCache();
  await loadWindows();
  renderLinks(); // 初始空态：隐藏结果区，更新计数
}

function bindEvents() {
  document.getElementById('fetchBtn').addEventListener('click', () => fetchLinks());
  document.getElementById('tagBtn').addEventListener('click', openTagModal);
  document.getElementById('filterInput').addEventListener('input', renderLinks);
  document.getElementById('linkTypeSelect').addEventListener('change', () => { renderLinks(); updateFetchedBanner(); });
  document.getElementById('selectAll').addEventListener('change', onSelectAll);
  document.getElementById('copyBtn').addEventListener('click', copyAll);
  document.getElementById('openNewWindowBtn').addEventListener('click', () => openAll(true));
  document.getElementById('openCurrentWindowBtn').addEventListener('click', () => openAll(false));
  document.getElementById('clearCacheBtn').addEventListener('click', clearCache);

  document.getElementById('expandBtn').addEventListener('click', () => {
    state.expandAll = !state.expandAll;
    applyExpandState();
  });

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

  // 按标签提取：齿轮菜单入口 + 模态框
  document.getElementById('tagFetchBtn').addEventListener('click', e => {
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
}

function applyExpandState() {
  document.getElementById('linkList').classList.toggle('expanded', state.expandAll);
  document.getElementById('expandBtn').classList.toggle('is-expanded', state.expandAll);
  document.getElementById('expandLabel').textContent = state.expandAll ? '收起' : '展开全部';
}

// ============ 按标签提取（模态框） ============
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

    // 用 getLastFocused 可靠获取打开弹窗前的当前窗口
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

// ============ 布局 ============
// 结果区与底部操作栏始终可见（结构对齐设计稿），无需显隐切换
function updateLayout() {}

// 提取结果由列表头「共找到 N 个链接」与 Toast 反馈，不再使用横幅
function updateFetchedBanner() {}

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
    // 仅取最外层匹配元素，避免嵌套重复遍历（链接按 href 去重）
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
  // 防御：事件处理器可能传入 MouseEvent 等非字符串参数，统一归一化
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
    updateFetchedBanner();
    if (state.links.length === 0) {
      toast(tagFragment ? '没有匹配到标签或标签内无链接' : '该页面没有可提取的链接');
    } else {
      toast(tagFragment
        ? `已在 ${state.matched} 个标签中找到 ${state.links.length} 个链接`
        : `已获取 ${state.links.length} 个链接`);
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
function renderLinks() {
  const ul = document.getElementById('linkList');
  const empty = document.getElementById('emptyHint');
  ul.innerHTML = '';

  const filtered = getVisibleLinks();
  updateLayout();
  document.getElementById('resultCount').textContent = filtered.length;

  if (filtered.length === 0) {
    empty.hidden = false;
    const t = document.getElementById('emptyTitle');
    const s = document.getElementById('emptySub');
    if (state.links.length === 0) {
      t.textContent = '还没有提取链接';
      s.textContent = '选择窗口与标签页后，点击「获取指定标签的链接」开始';
    } else {
      t.textContent = '没有匹配的链接';
      s.textContent = '试试切换链接类型或清空过滤关键词';
    }
  } else {
    empty.hidden = true;
  }

  filtered.forEach(link => {
    const opened = isOpened(link.href);
    const li = document.createElement('li');
    li.className = 'link-row' + (opened ? ' opened' : '');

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

    // 主区：上一行 URL，下一行标题
    const main = document.createElement('div');
    main.className = 'link-main';

    const line = document.createElement('div');
    line.className = 'link-line';
    const urlEl = document.createElement('a');
    urlEl.className = 'link-url';
    urlEl.textContent = link.href;
    urlEl.href = link.href;
    urlEl.target = '_blank';
    urlEl.rel = 'noreferrer';
    urlEl.title = link.href;
    line.appendChild(urlEl);
    if (opened) {
      const tag = document.createElement('span');
      tag.className = 'link-tag';
      tag.textContent = '已打开';
      line.appendChild(tag);
    }
    main.appendChild(line);

    if (link.text) {
      const textEl = document.createElement('div');
      textEl.className = 'link-text';
      textEl.textContent = link.text;
      textEl.title = link.text;
      main.appendChild(textEl);
    }

    // 右侧：竖向分隔线 + 外链打开图标
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    const sep = document.createElement('span');
    sep.className = 'row-sep';
    const openBtn = document.createElement('button');
    openBtn.className = 'icon-btn row-open';
    openBtn.type = 'button';
    openBtn.title = '在新标签页打开';
    openBtn.innerHTML = icon('external', 16);
    openBtn.addEventListener('click', e => { e.stopPropagation(); openOne(link.href); });
    actions.appendChild(sep);
    actions.appendChild(openBtn);

    li.appendChild(cbWrap);
    li.appendChild(main);
    li.appendChild(actions);

    // 点击行切换勾选（点链接 / 打开按钮除外）
    li.addEventListener('click', e => {
      if (e.target.closest('.row-open') || e.target.closest('.link-url')) return;
      cb.checked = !cb.checked;
      cb.dispatchEvent(new Event('change'));
    });

    ul.appendChild(li);
  });

  updateSelectAllState();
  updateCounts();
}

// ============ 过滤 / 类型 ============
function getKeyword() {
  return document.getElementById('filterInput').value.trim().toLowerCase();
}

function getType() {
  return document.getElementById('linkTypeSelect').value;
}

function typeLabel() {
  const t = getType();
  if (t === 'view') return '仅详情页';
  if (t === 'magnet') return '仅磁力/种子';
  return '全部链接';
}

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

async function copyOne(href) {
  try { await navigator.clipboard.writeText(href); }
  catch { fallbackCopy(href); }
  toast('已复制链接');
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
    updateFetchedBanner();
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
    updateFetchedBanner();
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
  document.getElementById('gearMenu').hidden = true;
  renderLinks();
  updateFetchedBanner();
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
