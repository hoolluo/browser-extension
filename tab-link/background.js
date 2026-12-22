// background service worker：按用户选择的「显示模式」决定点工具栏图标时打开什么
// displayMode: 'popup'（默认弹窗）| 'sidepanel'（右侧停靠）| 'leftwindow'（左侧贴边窗口）
const MODE_KEY = 'displayMode';
const DEFAULT_MODE = 'popup';

async function getMode() {
  try {
    const data = await chrome.storage.local.get(MODE_KEY);
    return data[MODE_KEY] || DEFAULT_MODE;
  } catch (e) {
    return DEFAULT_MODE;
  }
}

// popup 模式：让系统直接弹默认 popup（此时 onClicked 不会触发）
// 其余模式：清空 popup，点击交给 onClicked 自行打开侧边栏 / 窗口
async function applyMode(mode) {
  try {
    await chrome.action.setPopup({ popup: mode === 'popup' ? 'popup.html' : '' });
  } catch (e) {
    console.error('applyMode setPopup failed', e);
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await applyMode(await getMode());
});

// 浏览器重启后重新应用，避免 setPopup 状态丢失
chrome.runtime.onStartup.addListener(async () => {
  await applyMode(await getMode());
});

// popup 内切换模式后通知后台即时生效
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'displayModeChanged') {
    applyMode(msg.mode);
    sendResponse({ ok: true });
  }
  return true;
});

// 仅当未设置 popup 时触发（sidepanel / leftwindow 模式）
chrome.action.onClicked.addListener(async (tab) => {
  const mode = await getMode();
  try {
    if (mode === 'sidepanel') {
      await chrome.sidePanel.open({ windowId: tab.windowId });
    } else if (mode === 'leftwindow') {
      await chrome.windows.create({
        url: 'popup.html?mode=window',
        type: 'popup',
        left: 0,
        top: 0,
        width: 400,
        height: 900,
        focused: true,
      });
    }
  } catch (e) {
    console.error('open action UI failed', e);
  }
});
