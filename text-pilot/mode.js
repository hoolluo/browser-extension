// 视图形态标记：?mode=sidepanel 右侧侧边栏；?mode=window 左侧停靠窗口；无参数即默认弹窗
// 放在 head 里尽早执行，避免停靠模式先按弹窗尺寸渲染再跳变的闪烁
// 注意：MV3 的 CSP 禁止内联脚本，因此必须使用外部文件
(function () {
  try {
    var m = new URLSearchParams(location.search).get('mode');
    if (m === 'sidepanel') document.documentElement.classList.add('view-sidepanel');
    else if (m === 'window') document.documentElement.classList.add('view-window');
  } catch (e) {}
})();
