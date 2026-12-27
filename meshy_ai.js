/* =========================================================================
   MeshyApp — связующий UI-модуль в стиле Meshy для «3D Баловство»:
   порядок вкладок-рейла, hero, быстрое создание, недавние модели, ассеты
   и хуки жизненного цикла (onTabChange / onModelBuilt / onFrame / init).
   ========================================================================= */
(function () {
  'use strict';

  const C = window.MeshyCore;
  const $ = C.$;

  const TAB_ORDER = ['agent', 'photo', 'text', 'sketch', 'print', 'animate', 'editor', 'library'];

  const QUICK_CHIPS = ['Синий КАМАЗ с прицепом', 'Робот', 'Кружка', 'Внедорожник', 'Дрон', 'Ракета', 'Ваза', 'Гиперкар', 'Танк', 'Меч'];

  const EXAMPLES = [
    { ico: '🤖', title: 'Робот-андроид', sub: 'Персонаж · параметрический', prompt: 'робот-андроид', tone: 'lime' },
    { ico: '🚛', title: 'КАМАЗ с прицепом', sub: 'Транспорт · 30+ деталей', prompt: 'синий КАМАЗ с прицепом', tone: 'pink' },
    { ico: '🚀', title: 'Космический истребитель', sub: 'Авиация · футуризм', prompt: 'космический истребитель', tone: 'mint' },
    { ico: '☕', title: 'Керамическая кружка', sub: 'Посуда · для 3D-печати', prompt: 'кружка с ручкой', tone: 'amber' },
    { ico: '🏎️', title: 'Спортивный гиперкар', sub: 'Транспорт · PBR-глянец', prompt: 'спортивный гиперкар', tone: 'pink' },
    { ico: '⚔️', title: 'Легендарный меч', sub: 'Фэнтези · сталь и золото', prompt: 'легендарный меч', tone: 'lime' },
    { ico: '🛰️', title: 'Космическая ракета', sub: 'Космос · для печати', prompt: 'ракета', tone: 'mint' },
    { ico: '🎸', title: 'Электрогитара', sub: 'Музыка · дерево и металл', prompt: 'электрогитара', tone: 'amber' }
  ];

  let inited = false;
  let assetsCache = null;
  let assetsLoading = false;
  let currentMode = 'quick';

  // ------------------------------------------------------------------ ВКЛАДКИ
  function reorderTabs() {
    const grid = document.querySelector('.studio-tabs-grid');
    if (!grid) return;
    grid.style.gridTemplateColumns = '';
    const byTab = {};
    grid.querySelectorAll('.tab-btn').forEach((b) => { if (b.dataset.tab) byTab[b.dataset.tab] = b; });
    TAB_ORDER.forEach((tab) => { if (byTab[tab]) grid.appendChild(byTab[tab]); });
    grid.querySelectorAll('.tab-btn').forEach((b) => { if (!TAB_ORDER.includes(b.dataset.tab)) grid.appendChild(b); });
  }

  function openTool(tab) {
    if (typeof window.setStudioTab === 'function') window.setStudioTab(tab);
    if (window.innerWidth < 960 && typeof window.setMobileTab === 'function') window.setMobileTab('studio');
  }

  // ------------------------------------------------------------------ БЫСТРОЕ СОЗДАНИЕ
  function setMode(mode) {
    currentMode = mode === 'chat' ? 'chat' : 'quick';
    document.querySelectorAll('#agent-mode-switch .m-seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.agentMode === currentMode);
    });
    const quick = $('agent-quick'), chat = $('agent-chat');
    if (quick) quick.classList.toggle('hidden', currentMode !== 'quick');
    if (chat) chat.classList.toggle('hidden', currentMode !== 'chat');
    if (currentMode === 'chat') {
      if (window.MeshyAgent) window.MeshyAgent.init();
      const log = $('agent-chat-log');
      if (log) log.scrollTop = log.scrollHeight;
      const panel = chat ? chat.closest('.panel-body') : null;
      if (panel) panel.scrollTop = panel.scrollHeight;
    }
  }

  function focusQuickPrompt() {
    setMode('quick');
    const el = $('agent-quick-prompt');
    if (el) {
      try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
      el.focus();
    }
  }

  function tryImages() {
    openTool('photo');
  }

  function useQuickChip(text) {
    const el = $('agent-quick-prompt');
    if (el) { el.value = text; el.focus(); }
  }

  async function quickGenerate() {
    const el = $('agent-quick-prompt');
    const prompt = el ? el.value.trim() : '';
    if (!prompt) { C.toast('Опишите, что создать', 'warning'); if (el) el.focus(); return; }
    if (!window.MeshyAgent) { C.toast('Агент ещё загружается…', 'info'); return; }
    if (window.MeshyAgent.init) window.MeshyAgent.init();
    const ok = await window.MeshyAgent.createFromPrompt(prompt, { fromQuick: true });
    if (!ok) setMode('chat');
  }

  function clearChat() {
    if (window.MeshyAgent) window.MeshyAgent.clearChat();
  }

  function populateQuick() {
    const chips = $('agent-quick-chips');
    if (chips) {
      chips.innerHTML = QUICK_CHIPS.map((t) => `<button class="m-chip" type="button">${C.esc(t)}</button>`).join('');
      Array.from(chips.children).forEach((b, i) => { b.onclick = () => useQuickChip(QUICK_CHIPS[i]); });
    }
    const grid = $('agent-example-grid');
    if (grid) {
      grid.innerHTML = EXAMPLES.map((ex, i) => `
        <button class="m-example-card tone-${ex.tone}" type="button" data-idx="${i}">
          <span class="m-ex-ico">${ex.ico}</span>
          <span class="m-ex-text"><b>${C.esc(ex.title)}</b><span class="m-ex-sub">${C.esc(ex.sub)}</span></span>
        </button>`).join('');
      grid.querySelectorAll('[data-idx]').forEach((b) => {
        b.onclick = () => {
          const ex = EXAMPLES[Number(b.dataset.idx)];
          if (!ex) return;
          useQuickChip(ex.prompt);
          quickGenerate();
        };
      });
    }
  }

  function refreshRecent() {
    const box = $('agent-recent-box');
    if (!box) return;
    const lib = (window.APP_STATE && window.APP_STATE.sessionLibrary) || [];
    const items = lib.slice(0, 5);
    if (!items.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<span class="m-field-label">Недавние модели</span><div class="m-recent-row"></div>`;
    const row = box.querySelector('.m-recent-row');
    items.forEach((it) => {
      const b = document.createElement('button');
      b.className = 'm-recent-card';
      b.type = 'button';
      b.title = it.name || 'Модель';
      const thumb = it.thumb ? `<img src="${it.thumb}" alt="" />` : `<span class="m-recent-thumb">🧊</span>`;
      b.innerHTML = `<span class="m-recent-pic">${thumb}</span><span class="m-recent-name">${C.esc(it.name || 'Модель')}</span>`;
      b.onclick = () => {
        if (typeof window.loadFromHistoryItem === 'function') window.loadFromHistoryItem(it);
      };
      row.appendChild(b);
    });
  }

  // ------------------------------------------------------------------ АССЕТЫ (ЛОКАЛЬНЫЕ GLB)
  async function renderAssets(force) {
    const grid = $('assets-local-grid');
    if (!grid) return;
    if (assetsCache && !force) { paintAssets(assetsCache); return; }
    if (assetsLoading) return;
    if (!window.SEARCH_HUB || typeof window.SEARCH_HUB.loadLocalCatalog !== 'function') {
      grid.innerHTML = '<p class="hint-text" style="grid-column:1/-1;">Каталог локальных моделей ещё загружается…</p>';
      return;
    }
    assetsLoading = true;
    grid.innerHTML = '<p class="hint-text" style="grid-column:1/-1;">Загружаю офлайн-каталог 3D-моделей…</p>';
    try {
      const items = await window.SEARCH_HUB.loadLocalCatalog();
      assetsCache = Array.isArray(items) ? items : [];
      paintAssets(assetsCache);
    } catch (e) {
      grid.innerHTML = '<p class="hint-text" style="grid-column:1/-1;">Не удалось загрузить каталог локальных моделей.</p>';
    } finally {
      assetsLoading = false;
    }
  }

  function paintAssets(items) {
    const grid = $('assets-local-grid');
    if (!grid) return;
    if (!items.length) {
      grid.innerHTML = '<p class="hint-text" style="grid-column:1/-1;">Локальные модели не найдены.</p>';
      return;
    }
    grid.innerHTML = items.map((it, i) => `
      <button class="lib-card m-asset-card" type="button" data-asset="${i}" title="${C.esc(it.name || '')}">
        <div class="lib-thumb">${it.thumb ? `<img src="${C.esc(it.thumb)}" alt="" loading="lazy" onerror="this.style.display='none'" />` : '<span class="asset-fallback">🧊</span>'}<span class="lib-tag">${C.esc(it.category || 'GLB')}</span></div>
        <div class="lib-info"><div class="lib-name">${C.esc(it.name || 'Модель')}</div><div class="lib-sub">${C.esc(it.source || 'Офлайн-набор')}${it.credit ? ' · ' + C.esc(String(it.credit).split(',')[0]) : ''}</div></div>
      </button>`).join('');
    grid.querySelectorAll('[data-asset]').forEach((b) => {
      b.onclick = async () => {
        const item = items[Number(b.dataset.asset)];
        if (!item) return;
        if (window.MeshyPrint) window.MeshyPrint.reset();
        const ok = await window.SEARCH_HUB.loadSearchItem(item);
        if (ok && window.innerWidth < 960) window.setMobileTab('viewport');
      };
    });
  }

  // ------------------------------------------------------------------ ХУКИ ЖИЗНЕННОГО ЦИКЛА
  function onTabChange(tab) {
    try {
      if (tab === 'animate' && window.MeshyAnim) window.MeshyAnim.bind();
      if (tab === 'library') renderAssets();
      if (tab === 'agent') refreshRecent();
      if (tab === 'print' && C.hasModel() && window.MeshyPrint && !window.MeshyPrint.lastReport) {
        setTimeout(() => { try { window.MeshyPrint.runCheck({ silent: true }); } catch (e) {} }, 80);
      }
    } catch (e) {}
  }

  function onModelBuilt(blueprint) {
    try { if (window.MeshyAnim) window.MeshyAnim.reset(); } catch (e) {}
    try { if (window.MeshyPBR) window.MeshyPBR.reapply(); } catch (e) {}
    try { if (window.MeshyPrint) window.MeshyPrint.reset(); } catch (e) {}
    try { refreshRecent(); } catch (e) {}
    try {
      const st = window.APP_STATE || {};
      if (st.activeTab === 'print' && window.MeshyPrint && C.hasModel()) {
        setTimeout(() => { try { window.MeshyPrint.runCheck({ silent: true }); } catch (e) {} }, 80);
      }
    } catch (e) {}
  }

  function onFrame(elapsed, delta) {
    try { if (window.MeshyAnim) window.MeshyAnim.tick(delta); } catch (e) {}
  }

  function init() {
    if (inited) return;
    inited = true;
    reorderTabs();
    populateQuick();
    refreshRecent();
    try { if (window.MeshyAgent) window.MeshyAgent.init(); } catch (e) { console.error('MeshyAgent init', e); }
    try { if (window.MeshyAnim) window.MeshyAnim.bind(); } catch (e) { console.error('MeshyAnim init', e); }
    try { if (window.MeshyPrint) window.MeshyPrint.bind(); } catch (e) { console.error('MeshyPrint init', e); }
    try { if (window.MeshyPBR) window.MeshyPBR.refreshStatus(); } catch (e) {}
    const tab = (window.APP_STATE && window.APP_STATE.activeTab) || 'agent';
    if (typeof window.setStudioTab === 'function') window.setStudioTab(tab);
    setMode(currentMode);
    // фоновая подгрузка офлайн-каталога для вкладки «Ассеты»
    setTimeout(() => { renderAssets().catch(() => {}); }, 700);
  }

  window.MeshyApp = {
    init, onTabChange, onModelBuilt, onFrame,
    setMode, quickGenerate, focusQuickPrompt, tryImages, clearChat, openTool,
    useQuickChip, renderAssets, refreshRecent,
    get mode() { return currentMode; },
    EXAMPLES, TAB_ORDER
  };
  window.MeshyUI = window.MeshyApp;
})();
