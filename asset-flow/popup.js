'use strict';

const VERSION_PAGE_URL = 'https://erp.astroai-in.com/admin/io/login';
const DEFAULT_CDN = 'https://cdn.astroai.com';
const DEFAULT_SETTINGS = { rememberVersion: true, autoCopy: true, historyLimit: 10 };
const HISTORY_LIMITS = [5, 10, 20, 50];

const ICONS = {
  grid: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/>
    <rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/>
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/>
    <rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>
  </svg>`,
  code: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
    <path d="M9 18l-5-6 5-6"/><path d="M15 6l5 6-5 6"/>
  </svg>`,
  palette: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 3s6.2 6.4 6.2 10.2A6.2 6.2 0 0 1 5.8 13.2C5.8 9.4 12 3 12 3z"/>
  </svg>`,
  box: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/>
  </svg>`,
  plus: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
    <path d="M12 5v14M5 12h14"/>
  </svg>`,
  font: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
    <path d="M5 19.5L10.8 5h2.4L19 19.5"/>
    <path d="M7.8 14.6h8.4"/>
  </svg>`,
  check: `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
    <path d="M5 12.5l4.5 4.5L19 7"/>
  </svg>`,
};

const BUILTIN_PRESETS = [
  {
    id: 'default',
    name: '默认资源',
    short: '默认资源',
    desc: 'ERP 常用静态资源',
    icon: 'grid',
    text: [
      'erp/source/assets/js/base/public.min.js',
      'erp/source/assets/js/base/tabs.min.js',
      'erp/source/assets/js/base/menu.min.js',
      'erp/source/assets/js/base/theme-option.min.js',
      '',
      'erp/source/assets/css/base/astroai.css.map',
      'erp/source/assets/css/base/global.css.map',
      'erp/source/assets/css/base/menu.css.map',
      'erp/source/assets/css/development-project.css.map',
      '',
      'erp/source/common/cn/css/layout.css',
      'erp/source/common/en/css/layout.css',
      '',
      'erp/source/assets/components/as-table.min.js',
      'erp/source/assets/components/as-lay.min.js',
      'erp/source/assets/components/as-form.min.js',
      '',
      'erp/source/admin/js/work_order.js',
      'erp/source/admin/js/util-common.js',
      'erp/source/assets/icomoon/style.css',
      '',
      'erp/source/layui/font/iconfont.eot',
      'erp/source/layui/font/iconfont.svg',
      'erp/source/layui/font/iconfont.ttf',
      'erp/source/layui/font/iconfont.woff',
      'erp/source/layui/font/iconfont.woff2',
      '',
      'erp/source/layui/layui.js',
      'erp/source/layui/css/layui.css',
    ].join('\n'),
  },
  {
    id: 'js',
    name: 'JS 基础库',
    short: '基础库',
    desc: 'JavaScript 文件',
    icon: 'code',
    text: [
      'erp/source/assets/js/base/public.min.js',
      'erp/source/assets/js/base/tabs.min.js',
      'erp/source/assets/js/base/menu.min.js',
      'erp/source/assets/js/base/theme-option.min.js',
      'erp/source/assets/components/as-table.min.js',
      'erp/source/assets/components/as-lay.min.js',
      'erp/source/assets/components/as-form.min.js',
      'erp/source/admin/js/work_order.js',
      'erp/source/admin/js/util-common.js',
    ].join('\n'),
  },
  {
    id: 'css',
    name: 'CSS 样式',
    short: 'CSS 样式',
    desc: 'CSS / SCSS 文件',
    icon: 'palette',
    text: [
      'erp/source/assets/css/base/astroai.css.map',
      'erp/source/assets/css/base/global.css.map',
      'erp/source/assets/css/base/menu.css.map',
      'erp/source/assets/css/development-project.css.map',
      'erp/source/common/cn/css/layout.css',
      'erp/source/common/en/css/layout.css',
      'erp/source/assets/icomoon/style.css',
    ].join('\n'),
  },
  {
    id: 'layui',
    name: 'Layui',
    short: 'Layui',
    desc: 'Layui 样式与字体',
    icon: 'box',
    text: [
      'erp/source/layui/layui.js',
      'erp/source/layui/css/layui.css',
      'erp/source/layui/font/iconfont.eot',
      'erp/source/layui/font/iconfont.svg',
      'erp/source/layui/font/iconfont.ttf',
      'erp/source/layui/font/iconfont.woff',
      'erp/source/layui/font/iconfont.woff2',
    ].join('\n'),
  },
  {
    id: 'icomoon',
    name: 'Icomoon',
    short: 'Icomoon',
    desc: 'PC / MB / ERP 三套完整图标包',
    icon: 'font',
    nonVersioned: [
      'source/public/pc/assets/icomoon/',
      'source/public/mb/assets/icomoon/',
    ],
    text: [
      'source/public/pc/assets/icomoon/demo.html',
      'source/public/pc/assets/icomoon/selection.json',
      'source/public/pc/assets/icomoon/style.css',
      'source/public/pc/assets/icomoon/demo-files/demo.css',
      'source/public/pc/assets/icomoon/demo-files/demo.js',
      'source/public/pc/assets/icomoon/fonts/icomoon.eot',
      'source/public/pc/assets/icomoon/fonts/icomoon.svg',
      'source/public/pc/assets/icomoon/fonts/icomoon.ttf',
      'source/public/pc/assets/icomoon/fonts/icomoon.woff',
      'source/public/mb/assets/icomoon/demo.html',
      'source/public/mb/assets/icomoon/selection.json',
      'source/public/mb/assets/icomoon/style.css',
      'source/public/mb/assets/icomoon/demo-files/demo.css',
      'source/public/mb/assets/icomoon/demo-files/demo.js',
      'source/public/mb/assets/icomoon/fonts/icomoon.eot',
      'source/public/mb/assets/icomoon/fonts/icomoon.svg',
      'source/public/mb/assets/icomoon/fonts/icomoon.ttf',
      'source/public/mb/assets/icomoon/fonts/icomoon.woff',
      'erp/source/assets/icomoon/demo.html',
      'erp/source/assets/icomoon/selection.json',
      'erp/source/assets/icomoon/style.css',
      'erp/source/assets/icomoon/demo-files/demo.css',
      'erp/source/assets/icomoon/demo-files/demo.js',
      'erp/source/assets/icomoon/fonts/icomoon.eot',
      'erp/source/assets/icomoon/fonts/icomoon.svg',
      'erp/source/assets/icomoon/fonts/icomoon.ttf',
      'erp/source/assets/icomoon/fonts/icomoon.woff',
    ].join('\n'),
  },
];

const STORAGE_KEYS = ['version', 'cdn', 'versionHistory', 'customText', 'settings'];

const els = {
  version: document.getElementById('version'),
  cdn: document.getElementById('cdn'),
  paths: document.getElementById('paths'),
  chips: document.getElementById('chips'),
  results: document.getElementById('results'),
  preview: document.getElementById('preview'),
  statusText: document.getElementById('status-text'),
  countLocal: document.getElementById('count-local'),
  countCdn: document.getElementById('count-cdn'),
  btnFetch: document.getElementById('btn-fetch'),
  presetList: document.getElementById('preset-list'),
  btnApplyPresets: document.getElementById('btn-apply-presets'),
  historyList: document.getElementById('history-list'),
  historyEmpty: document.getElementById('history-empty'),
  btnClearHistory: document.getElementById('btn-clear-history'),
  switchRemember: document.getElementById('switch-remember'),
  settingDisplayMode: document.getElementById('setting-display-mode'),
  switchAutocopy: document.getElementById('switch-autocopy'),
  settingLimit: document.getElementById('setting-limit'),
  settingCdn: document.getElementById('setting-cdn'),
  btnSaveSettings: document.getElementById('btn-save-settings'),
  settingsState: document.getElementById('settings-state'),
  customPaths: document.getElementById('custom-paths'),
  customCount: document.getElementById('custom-count'),
  btnSaveCustom: document.getElementById('btn-save-custom'),
  dialogTitle: document.getElementById('dialog-title'),
  dialogMessage: document.getElementById('dialog-message'),
  dialogList: document.getElementById('dialog-list'),
  dialogActions: document.getElementById('dialog-actions'),
  toast: document.getElementById('toast'),
};

const state = {
  version: '',
  cdn: DEFAULT_CDN,
  versionHistory: [],
  customText: '',
  settings: { ...DEFAULT_SETTINGS },
  result: null,
  activePanel: 'local',
  nonVersionedPrefixes: [],
  selectedPresets: new Set(),
  settingsDraft: { ...DEFAULT_SETTINGS },
  customInitial: '',
};

const store = {
  get: (keys) => new Promise((resolve) => chrome.storage.local.get(keys, resolve)),
  set: (obj) => new Promise((resolve) => chrome.storage.local.set(obj, resolve)),
  clear: () => new Promise((resolve) => chrome.storage.local.clear(resolve)),
};

/* ---------- 基础工具 ---------- */

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[c]);
}

function normalizeLines(text) {
  return String(text).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function normalizeText(text) {
  return normalizeLines(text).join('\n');
}

function appendLines(current, newLines) {
  const lines = normalizeLines(current);
  const seen = new Set(lines);
  newLines.forEach((raw) => {
    const line = raw.trim();
    if (line && !seen.has(line)) {
      seen.add(line);
      lines.push(line);
    }
  });
  return lines.join('\n');
}

function formatTime(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

let toastTimer;
function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 1800);
}

function customPreset() {
  return {
    id: 'custom',
    name: '自定义',
    short: '自定义',
    desc: '编辑自己的资源列表',
    icon: 'plus',
    custom: true,
    text: state.customText,
  };
}

function presetList() {
  return [...BUILTIN_PRESETS, customPreset()];
}

function presetById(id) {
  return presetList().find((preset) => preset.id === id);
}

function presetForText(text) {
  const key = normalizeText(text);
  if (!key) return null;
  return presetList().find((preset) => preset.text && normalizeText(preset.text) === key);
}

/* ---------- 复制 ---------- */

async function copyToClipboard(text) {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    const temp = document.createElement('textarea');
    temp.value = text;
    temp.style.position = 'fixed';
    temp.style.opacity = '0';
    document.body.appendChild(temp);
    temp.select();
    const ok = document.execCommand('copy');
    temp.remove();
    return ok;
  }
}

/* ---------- 浮层 ---------- */

function openOverlay(id) {
  document.getElementById(id).hidden = false;
}

function closeOverlay(id) {
  const overlay = document.getElementById(id);
  if (overlay) overlay.hidden = true;
}

function closeTopOverlay() {
  const ids = ['overlay-dialog', 'overlay-custom', 'overlay-presets', 'overlay-history', 'overlay-settings'];
  for (const id of ids) {
    const overlay = document.getElementById(id);
    if (overlay && !overlay.hidden) {
      overlay.hidden = true;
      return;
    }
  }
}

function openDialog({ title, message = '', list = [], actions = [{ label: '知道了', style: 'primary' }] }) {
  els.dialogTitle.textContent = title;
  els.dialogMessage.textContent = message;
  els.dialogMessage.hidden = !message;

  els.dialogList.innerHTML = '';
  els.dialogList.hidden = list.length === 0;
  list.forEach((line) => {
    const row = document.createElement('div');
    row.textContent = line;
    els.dialogList.appendChild(row);
  });

  els.dialogActions.innerHTML = '';
  actions.forEach((action) => {
    const button = document.createElement('button');
    button.type = 'button';
    const style = action.style === 'primary' ? 'primary' : action.style === 'danger' ? 'danger' : 'subtle';
    button.className = `btn ${style} sm`;
    button.textContent = action.label;
    button.addEventListener('click', () => {
      closeOverlay('overlay-dialog');
      if (action.onClick) action.onClick();
    });
    els.dialogActions.appendChild(button);
  });

  openOverlay('overlay-dialog');
}

/* ---------- 版本号 ---------- */

function extractVersion(html) {
  const counts = new Map();
  const pattern = /\?(\d{8,})(?:[&#"'\s]|$)/g;
  let match;
  while ((match = pattern.exec(html))) {
    counts.set(match[1], (counts.get(match[1]) || 0) + 1);
  }
  if (!counts.size) return '';
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0];
}

async function fetchVersion() {
  if (els.btnFetch.disabled) return;

  els.btnFetch.disabled = true;
  els.btnFetch.classList.add('loading');

  try {
    const response = await fetch(VERSION_PAGE_URL, { credentials: 'include', cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const version = extractVersion(await response.text());
    if (!version) throw new Error('页面中未找到版本号');

    els.version.value = version;
    commitVersion(version);
    toast(`已获取版本号 ${version}`);
  } catch (err) {
    const reason = err instanceof TypeError ? '无法访问该页面，请检查网络或站点权限' : err.message;
    openDialog({
      title: '获取版本号失败',
      message: `${reason}\n${VERSION_PAGE_URL}`,
      actions: [
        { label: '关闭' },
        { label: '重试', style: 'primary', onClick: fetchVersion },
      ],
    });
  } finally {
    els.btnFetch.disabled = false;
    els.btnFetch.classList.remove('loading');
  }
}

function commitVersion(version) {
  state.version = version;
  if (state.settings.rememberVersion) store.set({ version });

  if (!version) return;
  state.versionHistory = [
    { v: version, t: Date.now() },
    ...state.versionHistory.filter((item) => item.v !== version),
  ].slice(0, state.settings.historyLimit);
  store.set({ versionHistory: state.versionHistory });
  renderHistoryPanel();
}

function commitCdn(cdn) {
  state.cdn = cdn;
  store.set({ cdn });
}

/* ---------- 历史面板 ---------- */

function openHistoryPanel() {
  renderHistoryPanel();
  openOverlay('overlay-history');
}

function renderHistoryPanel() {
  els.historyList.innerHTML = '';
  els.historyEmpty.hidden = state.versionHistory.length > 0;
  els.btnClearHistory.disabled = state.versionHistory.length === 0;

  state.versionHistory.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'history-item';
    row.innerHTML = `
      <div class="history-main">
        <span class="history-version">${escapeHtml(item.v)}</span>
        <span class="history-time">${formatTime(item.t)}</span>
      </div>
      <button class="use-btn" type="button">使用</button>`;
    row.querySelector('.use-btn').addEventListener('click', () => {
      els.version.value = item.v;
      commitVersion(item.v);
      closeOverlay('overlay-history');
      toast(`已回填版本号 ${item.v}`);
    });
    els.historyList.appendChild(row);
  });
}

function clearHistory() {
  const count = state.versionHistory.length;
  if (!count) return;
  openDialog({
    title: '清空版本历史',
    message: `将删除全部 ${count} 条版本记录，此操作不可撤销。`,
    actions: [
      { label: '取消' },
      {
        label: '清空',
        style: 'danger',
        onClick: async () => {
          state.versionHistory = [];
          await store.set({ versionHistory: [] });
          renderHistoryPanel();
          toast('已清空历史版本');
        },
      },
    ],
  });
}

/* ---------- 资源预设 ---------- */

function applyPresetToPaths(preset, { appendIfManual }) {
  const current = els.paths.value;
  const manual = current.trim() && !presetForText(current);

  if (!manual) {
    els.paths.value = preset.text;
  } else {
    els.paths.value = appendIfManual
      ? appendLines(current, normalizeLines(preset.text))
      : preset.text;
  }
  state.nonVersionedPrefixes = preset.nonVersioned ? [...preset.nonVersioned] : [];
  afterPathsChange();
}

function quickApplyPreset(id) {
  const preset = presetById(id);
  if (!preset || preset.custom) return;

  const current = els.paths.value;
  if (!current.trim() || presetForText(current)) {
    applyPresetToPaths(preset, { appendIfManual: false });
    toast(`已应用「${preset.name}」`);
    return;
  }

  openDialog({
    title: '覆盖当前路径？',
    message: '资源路径包含手动编辑的内容，可以追加预设，或直接替换。',
    actions: [
      { label: '取消' },
      {
        label: '追加',
        onClick: () => {
          applyPresetToPaths(preset, { appendIfManual: true });
          toast(`已追加「${preset.name}」`);
        },
      },
      {
        label: '替换',
        style: 'primary',
        onClick: () => {
          els.paths.value = preset.text;
          afterPathsChange();
          toast(`已替换为「${preset.name}」`);
        },
      },
    ],
  });
}

function renderChips() {
  els.chips.innerHTML = '';

  BUILTIN_PRESETS.forEach((preset) => {
    const chip = document.createElement('button');
    chip.className = 'chip';
    chip.type = 'button';
    chip.dataset.presetId = preset.id;
    chip.innerHTML = `${ICONS[preset.icon]}<span>${escapeHtml(preset.short)}</span>`;
    els.chips.appendChild(chip);
  });

  const customChip = document.createElement('button');
  customChip.className = 'chip';
  customChip.type = 'button';
  customChip.dataset.action = 'custom';
  customChip.title = '编辑自定义资源';
  customChip.innerHTML = `${ICONS.plus}<span>自定义</span>`;
  els.chips.appendChild(customChip);

  highlightChips();
}

function highlightChips() {
  const current = normalizeText(els.paths.value);
  const match = current ? presetList().find((preset) => preset.text && normalizeText(preset.text) === current) : null;

  els.chips.querySelectorAll('.chip').forEach((chip) => {
    if (chip.dataset.action === 'custom') {
      chip.classList.toggle('active', !!match && match.custom);
      return;
    }
    chip.classList.toggle('active', !!match && chip.dataset.presetId === match.id);
  });
}

function openPresetPanel() {
  const current = normalizeText(els.paths.value);
  state.selectedPresets.clear();
  if (current) {
    BUILTIN_PRESETS.forEach((preset) => {
      if (normalizeText(preset.text) === current) state.selectedPresets.add(preset.id);
    });
  }
  renderPresetPanel();
  openOverlay('overlay-presets');
}

function renderPresetPanel() {
  els.presetList.innerHTML = '';

  BUILTIN_PRESETS.forEach((preset) => {
    const item = document.createElement('button');
    item.className = 'preset-item';
    item.type = 'button';
    item.dataset.presetId = preset.id;
    item.innerHTML = `
      <span class="preset-icon">${ICONS[preset.icon]}</span>
      <span class="preset-text">
        <span class="preset-name">${escapeHtml(preset.name)}</span>
        <span class="preset-desc">${escapeHtml(preset.desc)}</span>
      </span>
      <span class="preset-check">${ICONS.check}</span>`;
    if (state.selectedPresets.has(preset.id)) item.classList.add('selected');
    els.presetList.appendChild(item);
  });

  const customItem = document.createElement('button');
  customItem.className = 'preset-item';
  customItem.type = 'button';
  customItem.dataset.action = 'custom';
  customItem.innerHTML = `
    <span class="preset-icon">${ICONS.plus}</span>
    <span class="preset-text">
      <span class="preset-name">自定义</span>
      <span class="preset-desc">编辑自己的资源列表</span>
    </span>`;
  els.presetList.appendChild(customItem);

  const count = state.selectedPresets.size;
  els.btnApplyPresets.textContent = count ? `应用（${count}）` : '应用';
  els.btnApplyPresets.disabled = count === 0;
}

function applySelectedPresets() {
  const selected = BUILTIN_PRESETS.filter((preset) => state.selectedPresets.has(preset.id));
  if (!selected.length) return;

  const unionLines = [];
  selected.forEach((preset) => {
    normalizeLines(preset.text).forEach((line) => {
      if (!unionLines.includes(line)) unionLines.push(line);
    });
  });

  const unionText = unionLines.join('\n');
  const current = els.paths.value;

  if (!current.trim() || presetForText(current)) {
    els.paths.value = unionText;
  } else {
    els.paths.value = appendLines(current, unionLines);
  }

  afterPathsChange();
  closeOverlay('overlay-presets');
  toast(`已应用 ${selected.length} 个资源预设`);
}

/* ---------- 自定义资源 ---------- */

function openCustomEditor() {
  closeOverlay('overlay-presets');
  state.customInitial = (state.customText || els.paths.value || '').trim();
  els.customPaths.value = state.customText || els.paths.value || '';
  updateCustomState();
  openOverlay('overlay-custom');
  els.customPaths.focus();
  els.customPaths.setSelectionRange(0, 0);
  els.customPaths.scrollTop = 0;
}

function updateCustomState() {
  const count = normalizeLines(els.customPaths.value).length;
  els.customCount.textContent = `${count} 条路径`;
  const changed = normalizeText(els.customPaths.value) !== normalizeText(state.customInitial);
  els.btnSaveCustom.disabled = count === 0 || !changed;
}

function saveCustomResource() {
  const text = normalizeLines(els.customPaths.value).join('\n');
  if (!text) return;

  state.customText = text;
  store.set({ customText: text });

  const current = els.paths.value;
  if (!current.trim() || presetForText(current)) {
    els.paths.value = text;
  } else {
    els.paths.value = appendLines(current, normalizeLines(text));
  }

  afterPathsChange();
  renderChips();
  closeOverlay('overlay-custom');
  toast('已保存并应用自定义资源');
}

/* ---------- 显示模式（默认弹窗 / 右侧停靠 / 左侧停靠） ---------- */

function normalizeDisplayMode(mode) {
  return (mode === 'sidepanel' || mode === 'leftwindow') ? mode : 'popup';
}

// 当前页面所处的视图形态（由 mode.js 注入的 html class 判断）
function currentViewMode() {
  const c = document.documentElement.classList;
  if (c.contains('view-sidepanel')) return 'sidepanel';
  if (c.contains('view-window')) return 'leftwindow';
  return 'popup';
}

// 取真正的浏览器主窗口
// 注意：getLastFocused 的 windowTypes 参数在 Chrome 116+ 已废弃被忽略，
// 会返回最近聚焦的停靠窗口自身（popup 类型），必须用 getAll 过滤 type==='normal'
function withActiveBrowserWindow(cb) {
  try {
    chrome.windows.getAll({ windowTypes: ['normal'] }, (wins) => {
      const list = (wins || []).filter((w) => w.type === 'normal');
      if (!list.length) return cb(null);
      cb(list.find((w) => w.focused) || list[0]);
    });
  } catch (e) { cb(null); }
}

// 关闭当前已打开的视图形态（切换时避免新旧形态并存）
function closeCurrentView() {
  const from = currentViewMode();
  try {
    if (from === 'sidepanel') {
      withActiveBrowserWindow((bw) => {
        if (bw && chrome.sidePanel && chrome.sidePanel.close) {
          chrome.sidePanel.close({ windowId: bw.id });
        }
      });
    } else if (from === 'leftwindow' || from === 'popup') {
      window.close();
    }
  } catch (e) { console.error('closeCurrentView failed', e); }
}

// 立即打开指定形态（在点击手势内调用）
function openDisplayModeNow(mode) {
  const from = currentViewMode();
  if (from === mode) return; // 同模式无需操作
  try {
    if (mode === 'popup') {
      closeCurrentView();
      return;
    }
    if (mode === 'sidepanel') {
      withActiveBrowserWindow((bw) => {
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

async function applyDisplayMode(mode) {
  const value = normalizeDisplayMode(mode);
  openDisplayModeNow(value);
  try { await store.set({ displayMode: value }); } catch (e) {}
  try {
    const sent = chrome.runtime.sendMessage({ type: 'displayModeChanged', mode: value });
    if (sent && sent.catch) sent.catch(() => {});
  } catch (e) {}
  if (value === 'popup' && currentViewMode() === 'sidepanel') {
    toast('已切换为弹窗模式，点击工具栏图标即可弹出');
  }
}

// 左侧停靠：独立窗口加载时，把自身贴到屏幕左边缘，并给浏览器窗口让位；
// 关闭时由 background 监听 windows.onRemoved 恢复浏览器窗口
function applyWindowMode() {
  try {
    if (new URLSearchParams(location.search).get('mode') !== 'window') return;
    if (!chrome.windows || typeof chrome.windows.getCurrent !== 'function') return;
    const DOCK_W = 400;
    chrome.windows.getCurrent((self) => {
      if (!self) return;
      // 1) 自身贴左、占满高度
      chrome.windows.update(self.id, {
        left: 0,
        top: 0,
        width: DOCK_W,
        height: Math.round(window.screen.availHeight)
      });
      // 2) 给浏览器窗口让位
      withActiveBrowserWindow((bw) => {
        if (!bw || bw.id === self.id) return;
        chrome.storage.local.get('leftDockRestore', (data) => {
          const prev = data && data.leftDockRestore;
          if (prev && prev.dockWinId === self.id) return; // 本停靠窗口刷新，已让位过，跳过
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
                chrome.windows.get(win.id, (cur) => {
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
        });
      });
    });
  } catch (e) { /* ignore */ }
}

/* ---------- 设置 ---------- */

function openSettingsPanel() {
  state.settingsDraft = { ...state.settings };
  els.settingCdn.value = state.cdn;
  syncSettingsUI();
  openOverlay('overlay-settings');
}

function syncSettingsUI() {
  const draft = state.settingsDraft;
  els.switchRemember.setAttribute('aria-checked', String(draft.rememberVersion));
  els.switchAutocopy.setAttribute('aria-checked', String(draft.autoCopy));
  els.settingLimit.value = String(draft.historyLimit);

  const cdn = (els.settingCdn.value || '').trim().replace(/\/+$/, '');
  const changed = draft.rememberVersion !== state.settings.rememberVersion
    || draft.autoCopy !== state.settings.autoCopy
    || Number(draft.historyLimit) !== state.settings.historyLimit
    || cdn !== state.cdn;

  els.btnSaveSettings.disabled = !changed;
  els.settingsState.textContent = changed ? '有未保存的修改' : '暂无修改';
}

async function saveSettings() {
  const draft = state.settingsDraft;
  const cdn = (els.settingCdn.value.trim() || DEFAULT_CDN).replace(/\/+$/, '');

  if (!/^https?:\/\/.+/i.test(cdn)) {
    openDialog({ title: 'CDN 地址有误', message: '请填写以 http:// 或 https:// 开头的地址。' });
    return;
  }

  state.settings = {
    rememberVersion: draft.rememberVersion,
    autoCopy: draft.autoCopy,
    historyLimit: Number(draft.historyLimit),
  };
  state.cdn = cdn;
  els.cdn.value = cdn;
  state.versionHistory = state.versionHistory.slice(0, state.settings.historyLimit);

  await store.set({
    settings: state.settings,
    cdn,
    versionHistory: state.versionHistory,
    version: state.settings.rememberVersion ? state.version : '',
  });

  renderHistoryPanel();
  closeOverlay('overlay-settings');
  toast('设置已保存');
}

async function resetAllData() {
  await store.clear();
  state.version = '';
  state.cdn = DEFAULT_CDN;
  state.versionHistory = [];
  state.customText = '';
  state.settings = { ...DEFAULT_SETTINGS };
  state.settingsDraft = { ...DEFAULT_SETTINGS };
  state.result = null;
  state.nonVersionedPrefixes = [];

  els.version.value = '';
  els.cdn.value = DEFAULT_CDN;
  els.paths.value = BUILTIN_PRESETS[0].text;
  els.results.hidden = true;
  els.preview.textContent = '';

  renderChips();
  renderHistoryPanel();
  closeOverlay('overlay-settings');
  toast('已清空全部数据');
}

/* ---------- 生成 ---------- */

function buildLocalPaths(text) {
  const result = [];
  const seen = new Set();
  const add = (path) => {
    if (!seen.has(path)) {
      seen.add(path);
      result.push(path);
    }
  };

  normalizeLines(text).forEach((line) => {
    const file = line.replace(/^\/+/, '');
    const path = '/' + file;
    add(path);

    if (/\.min\.js$/i.test(file)) add(path.replace(/\.min\.js$/i, '.js'));
    if (/\.css\.map$/i.test(file)) {
      const base = path.replace(/\.css\.map$/i, '');
      add(base + '.css');
      add(base + '.scss');
    }
  });

  return result;
}

function allResultText() {
  if (!state.result) return '';
  return `${state.result.section1}\n\n${state.result.section2}`;
}

async function generate() {
  const version = els.version.value.trim();
  const cdnRaw = els.cdn.value.trim() || DEFAULT_CDN;

  if (!/^https?:\/\/.+/i.test(cdnRaw)) {
    openDialog({ title: 'CDN 地址有误', message: '请填写以 http:// 或 https:// 开头的地址。' });
    els.cdn.focus();
    return;
  }

  const invalid = [];
  els.paths.value.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    const file = line.replace(/^\/+/, '');
    if (!file || !/^[A-Za-z0-9._\-\/]+$/.test(file)) invalid.push(`第 ${index + 1} 行：${line}`);
  });

  if (invalid.length) {
    openDialog({
      title: '资源路径格式有误',
      message: '仅支持相对路径，不能包含空格、协议头或特殊字符。',
      list: invalid.slice(0, 5),
      actions: [{ label: '去修改', style: 'primary', onClick: () => els.paths.focus() }],
    });
    return;
  }

  const localPaths = buildLocalPaths(els.paths.value);
  if (!localPaths.length) {
    openDialog({ title: '还没有资源路径', message: '请先输入路径，或通过「预设配置」选择资源。' });
    return;
  }

  const base = cdnRaw.replace(/\/+$/, '');
  const cdnList = localPaths.map((path) => base + path);
  const versioned = version
    ? cdnList
        .map((url, i) => {
          const path = localPaths[i];
          const bare = path.replace(/^\/+/, '');
          if (state.nonVersionedPrefixes.some((p) => bare.startsWith(p))) return null;
          return `${url}?${version}`;
        })
        .filter(Boolean)
    : [];

  state.result = {
    section1: localPaths.join('\n'),
    section2: [cdnList.join('\n'), versioned.join('\n')].filter(Boolean).join('\n\n'),
    localCount: localPaths.length,
    cdnCount: cdnList.length,
    versionedCount: versioned.length,
  };

  els.cdn.value = base;
  commitCdn(base);
  commitVersion(version);

  els.results.hidden = false;
  els.countLocal.textContent = `${state.result.localCount} 条`;
  const cdnLabel = state.result.versionedCount
    ? `${cdnList.length} / ${state.result.versionedCount} 带版本`
    : `${cdnList.length} 条`;
  els.countCdn.textContent = cdnLabel;
  els.statusText.textContent = `生成完成 · ${state.result.localCount} 条路径 / ${cdnList.length} 条链接${versioned.length ? ` / ${versioned.length} 带版本` : ''}`;
  switchPanel('local');

  if (state.settings.autoCopy) {
    const copied = await copyToClipboard(allResultText());
    toast(copied ? '生成成功，已自动复制全部结果' : '生成成功，请手动复制结果');
  } else {
    toast('生成成功');
  }

  els.results.scrollIntoView({ block: 'nearest' });
}

function switchPanel(panel) {
  state.activePanel = panel;
  document.querySelectorAll('.result-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.panel === panel);
  });
  const text = state.result
    ? (panel === 'local' ? state.result.section1 : state.result.section2)
    : '';
  els.preview.textContent = text || '（暂无内容）';
}

function afterPathsChange() {
  highlightChips();
  const matched = presetForText(els.paths.value);
  state.nonVersionedPrefixes = matched && matched.nonVersioned ? [...matched.nonVersioned] : [];
}

/* ---------- 事件绑定 ---------- */

let versionTimer;
let cdnTimer;

function bindEvents() {
  els.version.addEventListener('input', () => {
    clearTimeout(versionTimer);
    versionTimer = setTimeout(() => commitVersion(els.version.value.trim()), 400);
  });

  els.cdn.addEventListener('input', () => {
    clearTimeout(cdnTimer);
    cdnTimer = setTimeout(() => {
      const value = els.cdn.value.trim().replace(/\/+$/, '');
      if (value) commitCdn(value);
    }, 400);
  });

  els.cdn.addEventListener('blur', () => {
    const value = els.cdn.value.trim().replace(/\/+$/, '');
    if (value) els.cdn.value = value;
  });

  els.paths.addEventListener('input', highlightChips);
  els.paths.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      generate();
    }
  });

  els.btnFetch.addEventListener('click', fetchVersion);
  document.getElementById('btn-generate').addEventListener('click', generate);
  document.getElementById('btn-open-history').addEventListener('click', openHistoryPanel);
  document.getElementById('btn-version-history').addEventListener('click', openHistoryPanel);
  document.getElementById('btn-open-settings').addEventListener('click', openSettingsPanel);
  document.getElementById('btn-open-presets').addEventListener('click', openPresetPanel);
  els.btnClearHistory.addEventListener('click', clearHistory);

  els.chips.addEventListener('click', (event) => {
    const chip = event.target.closest('.chip');
    if (!chip) return;
    if (chip.dataset.action === 'custom') {
      openCustomEditor();
      return;
    }
    quickApplyPreset(chip.dataset.presetId);
  });

  els.presetList.addEventListener('click', (event) => {
    const item = event.target.closest('.preset-item');
    if (!item) return;
    if (item.dataset.action === 'custom') {
      openCustomEditor();
      return;
    }
    const id = item.dataset.presetId;
    if (state.selectedPresets.has(id)) state.selectedPresets.delete(id);
    else state.selectedPresets.add(id);
    renderPresetPanel();
  });

  els.btnApplyPresets.addEventListener('click', applySelectedPresets);

  els.customPaths.addEventListener('input', updateCustomState);
  els.btnSaveCustom.addEventListener('click', saveCustomResource);

  els.switchRemember.addEventListener('click', () => {
    state.settingsDraft.rememberVersion = !state.settingsDraft.rememberVersion;
    syncSettingsUI();
  });
  els.settingDisplayMode.addEventListener('change', () => {
    applyDisplayMode(els.settingDisplayMode.value);
  });
  els.switchAutocopy.addEventListener('click', () => {
    state.settingsDraft.autoCopy = !state.settingsDraft.autoCopy;
    syncSettingsUI();
  });
  els.settingLimit.addEventListener('change', () => {
    state.settingsDraft.historyLimit = Number(els.settingLimit.value);
    syncSettingsUI();
  });
  els.settingCdn.addEventListener('input', syncSettingsUI);
  els.btnSaveSettings.addEventListener('click', saveSettings);
  document.getElementById('btn-reset-data').addEventListener('click', () => {
    openDialog({
      title: '清空全部数据',
      message: '将清除版本号、CDN、历史记录、自定义资源与设置，确定继续？',
      actions: [
        { label: '取消' },
        { label: '清空', style: 'danger', onClick: resetAllData },
      ],
    });
  });

  document.querySelectorAll('.result-tab').forEach((tab) => {
    tab.addEventListener('click', () => switchPanel(tab.dataset.panel));
  });

  document.getElementById('btn-copy-panel').addEventListener('click', async () => {
    if (!state.result) return;
    const text = state.activePanel === 'local' ? state.result.section1 : state.result.section2;
    if (await copyToClipboard(text)) {
      toast(state.activePanel === 'local' ? '已复制本地路径' : '已复制 CDN 链接');
    }
  });

  document.getElementById('btn-copy-all').addEventListener('click', async () => {
    if (!state.result) {
      toast('请先生成链接');
      return;
    }
    if (await copyToClipboard(allResultText())) toast('已复制全部内容');
  });

  document.querySelectorAll('[data-close]').forEach((button) => {
    button.addEventListener('click', () => closeOverlay(button.dataset.close));
  });

  document.querySelectorAll('.overlay').forEach((overlay) => {
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) overlay.hidden = true;
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeTopOverlay();
  });
}

/* ---------- 初始化 ---------- */

async function init() {
  const data = await store.get(STORAGE_KEYS);

  state.version = data.version || '';
  state.cdn = data.cdn || DEFAULT_CDN;
  state.versionHistory = Array.isArray(data.versionHistory) ? data.versionHistory : [];
  state.customText = typeof data.customText === 'string' ? data.customText : '';
  state.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
  if (!HISTORY_LIMITS.includes(Number(state.settings.historyLimit))) state.settings.historyLimit = 10;
  state.versionHistory = state.versionHistory.slice(0, state.settings.historyLimit);

  els.version.value = state.version;
  els.cdn.value = state.cdn;

  if (!els.paths.value.trim()) {
    els.paths.value = BUILTIN_PRESETS[0].text;
  }

  renderChips();
  renderHistoryPanel();

  applyWindowMode();

  const modeData = await store.get(['displayMode']);
  els.settingDisplayMode.value = normalizeDisplayMode(modeData.displayMode);

  bindEvents();
}

init();
