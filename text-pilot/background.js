// 后台逻辑：接收页面选择器的完成消息，尝试重新打开 popup
// （chrome.action.openPopup 需要 Chrome 127+，失败时回告诉页面脚本，由用户手动点击图标）

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg && msg.type === 'tabharvest:open-popup') {
        try {
            if (chrome.action && typeof chrome.action.openPopup === 'function') {
                chrome.action
                    .openPopup()
                    .then(() => sendResponse({ ok: true }))
                    .catch(() => sendResponse({ ok: false }));
            } else {
                sendResponse({ ok: false });
            }
        } catch (e) {
            sendResponse({ ok: false });
        }
        return true; // 异步响应
    }
    return false;
});

// ===== 显示模式：默认弹窗 / 右侧停靠 / 左侧停靠 =====
// displayMode: 'popup'（默认弹窗）| 'sidepanel'（右侧停靠）| 'leftwindow'（左侧贴边窗口）
const DISPLAY_MODE_KEY = 'displayMode';
const DEFAULT_DISPLAY_MODE = 'popup';

function normalizeDisplayMode(mode) {
    return (mode === 'sidepanel' || mode === 'leftwindow') ? mode : 'popup';
}

async function getDisplayMode() {
    try {
        const data = await chrome.storage.local.get(DISPLAY_MODE_KEY);
        return normalizeDisplayMode(data[DISPLAY_MODE_KEY]);
    } catch (e) {
        return DEFAULT_DISPLAY_MODE;
    }
}

// popup 模式：让系统直接弹默认 popup（此时 onClicked 不会触发）
// sidepanel 模式：清空 popup，并让点图标直接打开右侧侧边栏（Chrome 处理手势，最稳）
// leftwindow 模式：清空 popup，点击交给 onClicked 自行创建贴边窗口
async function applyDisplayMode(mode) {
    try {
        await chrome.action.setPopup({ popup: mode === 'popup' ? 'popup.html' : '' });
        if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
            await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: mode === 'sidepanel' });
        }
    } catch (e) {
        console.error('applyDisplayMode failed', e);
    }
}

// 侧边栏统一带 ?mode=sidepanel，使页面识别视图形态（宽高填满）
async function ensureSidePanelPath() {
    try {
        if (chrome.sidePanel && chrome.sidePanel.setOptions) {
            await chrome.sidePanel.setOptions({ path: 'popup.html?mode=sidepanel' });
        }
    } catch (e) {
        console.error('ensureSidePanelPath failed', e);
    }
}

chrome.runtime.onInstalled.addListener(async () => {
    await ensureSidePanelPath();
    await applyDisplayMode(await getDisplayMode());
});

// 浏览器重启后重新应用，避免 setPopup 状态丢失
chrome.runtime.onStartup.addListener(async () => {
    await ensureSidePanelPath();
    await applyDisplayMode(await getDisplayMode());
});

// popup 内切换模式后通知后台即时生效
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === 'displayModeChanged') {
        applyDisplayMode(normalizeDisplayMode(msg.mode));
        sendResponse({ ok: true });
    }
    return true;
});

// 以 storage 变化为准驱动模式应用：
// 弹窗切换后立刻 window.close()，sendMessage 可能来不及送达；storage 一旦写入成功必会触发此事件
chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[DISPLAY_MODE_KEY]) return;
    applyDisplayMode(normalizeDisplayMode(changes[DISPLAY_MODE_KEY].newValue));
});

// 仅当未设置 popup 时触发（sidepanel / leftwindow 模式）
chrome.action.onClicked.addListener(async (tab) => {
    const mode = await getDisplayMode();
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

// 停靠窗口关闭时，恢复被让位的浏览器窗口
chrome.windows.onRemoved.addListener(async (windowId) => {
    try {
        const data = await chrome.storage.local.get('leftDockRestore');
        const r = data && data.leftDockRestore;
        if (!r || r.dockWinId !== windowId) return;
        await chrome.storage.local.remove('leftDockRestore');
        await chrome.windows.update(r.id, { state: 'normal' });
        await chrome.windows.update(r.id, {
            left: r.left, top: r.top, width: r.width, height: r.height
        });
        if (r.state === 'maximized' || r.state === 'fullscreen') {
            await chrome.windows.update(r.id, { state: r.state });
        }
    } catch (e) {
        console.error('restore browser window failed', e);
    }
});
