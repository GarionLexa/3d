/* =========================================================================
   MeshyAgent — офлайн-агент: чат, /-команды, распознавание русских запросов,
   быстрое создание моделей, работа с фото, печатью, PBR, Low Poly и анимацией.
   ========================================================================= */
(function () {
  'use strict';

  const C = window.MeshyCore;
  const $ = C.$, esc = C.esc, sleep = C.sleep;
  const CHAT_KEY = 'meshy_agent_chat_v1';

  const SLASH = [
    { cmd: '/help', desc: 'Что умеет агент и список команд' },
    { cmd: '/photo', desc: 'Открыть Фото→3D и загрузить снимок' },
    { cmd: '/print', desc: 'Проверить модель для 3D-печати' },
    { cmd: '/fix', desc: 'Авто-исправить сетку (дыры, нормали)' },
    { cmd: '/split', desc: 'Разделить модель по пластинам стола' },
    { cmd: '/export', desc: 'Экспорт .GLB с PBR-текстурами' },
    { cmd: '/stl', desc: 'Экспорт .STL в миллиметрах для слайсера' },
    { cmd: '/3mf', desc: 'Экспорт .3MF для слайсера' },
    { cmd: '/pbr', desc: 'PBR-текстура (albedo + normal + roughness)' },
    { cmd: '/lowpoly', desc: 'Упростить сетку (Low Poly)' },
    { cmd: '/animate', desc: 'Открыть вкладку «Оживить»' },
    { cmd: '/relief', desc: 'Перейти к 2.5D-рельефу из фото' },
    { cmd: '/clear', desc: 'Очистить чат' }
  ];

  const MATERIAL_WORDS = [
    { re: /(золот|gold)/i, key: 'gold' },
    { re: /(хром|chrome|зеркал)/i, key: 'chrome' },
    { re: /(сталь|металл|steel|metal)/i, key: 'steel' },
    { re: /(дерев|wood)/i, key: 'wood' },
    { re: /(карбон|углеволок|carbon)/i, key: 'carbon' },
    { re: /(керамик|ceramic)/i, key: 'ceramic' },
    { re: /(глин|clay)/i, key: 'clay' },
    { re: /(мрамор|marble)/i, key: 'marble' },
    { re: /(стекл|glass|прозрач)/i, key: 'glass' },
    { re: /(неон|neon|светящ|подсвет)/i, key: 'neon' },
    { re: /(ткан|fabric)/i, key: 'fabric' },
    { re: /(камен|stone)/i, key: 'stone' }
  ];

  const ANIM_WORDS = [
    { re: /(танц|танец|dance|пляш)/i, id: 'dance' },
    { re: /(прыг|скач|bounce|jump)/i, id: 'bounce' },
    { re: /(пол[её]т|парит|пари\b|float|fly)/i, id: 'float' },
    { re: /(пульс|дыш|pulse)/i, id: 'pulse' },
    { re: /(кача|покачив|sway)/i, id: 'sway' },
    { re: /(ходьб|идти|шага|walk)/i, id: 'walk' },
    { re: /(волн|маха|wave)/i, id: 'wave' },
    { re: /(вращ|крути|турн|turntable|spin)/i, id: 'turntable' }
  ];

  const KNOWN_HINTS = ['танк', 'вертолёт', 'мотоцикл', 'лампа', 'дом', 'замок', 'корабль', 'самолёт', 'робот', 'дерево', 'цветок', 'стол', 'стул', 'фонарь', 'ракета', 'пицца', 'фура', 'камаз', 'внедорожник', 'дрон', 'ваза', 'кружка', 'гиперкар', 'машина', 'истребитель', 'меч', 'гитара'];

  const CREATE_RE = /(создай|сгенерир|построй|собери|сделай|нарисуй|хочу|нужн[аоы]?|сделайте|создайте|generate|create|build|make)/i;
  const EDIT_RE = /(покрас|перекрас|примени|установи|замени\s+материал|назначь|текстур|pbr|материал|отредактир|исправ\s+цвет)/i;

  let chat = [];
  let listening = false;
  let recognition = null;
  let inited = false;
  let busy = false;

  // ------------------------------------------------------------ DOM-СООБЩЕНИЯ
  function logEl() { return $('agent-chat-log'); }

  function scrollChat() {
    const box = $('agent-chat');
    if (!box || box.classList.contains('hidden')) return;
    const panel = box.closest('.panel-body');
    if (panel) panel.scrollTop = panel.scrollHeight;
  }

  function formatText(text) {
    return esc(text).replace(/`([^`]+)`/g, '<code>$1</code>');
  }

  function addMessage(role, text, actions, opts) {
    const log = logEl();
    if (!log) return;
    const wrap = document.createElement('div');
    wrap.className = 'm-msg ' + (role === 'user' ? 'user' : 'agent');
    wrap.innerHTML = `<div class="m-msg-avatar">${role === 'user' ? 'Я' : '✦'}</div><div class="m-msg-bubble"></div>`;
    const bubble = wrap.querySelector('.m-msg-bubble');
    bubble.innerHTML = formatText(text);
    if (actions && actions.length) {
      const bar = document.createElement('div');
      bar.className = 'm-msg-actions';
      actions.forEach((a) => {
        const b = document.createElement('button');
        b.className = 'm-msg-btn';
        b.textContent = a.label;
        b.onclick = () => { try { const r = a.run(); if (r && r.catch) r.catch(() => {}); } catch (e) {} };
        bar.appendChild(b);
      });
      bubble.appendChild(bar);
    }
    log.appendChild(wrap);
    if (!opts || !opts.noStore) {
      chat.push({ role, text });
      if (chat.length > 40) chat = chat.slice(-40);
      C.store.set(CHAT_KEY, chat);
    }
    log.scrollTop = log.scrollHeight;
    if (!opts || !opts.noScroll) scrollChat();
  }

  function showTyping() {
    const log = logEl();
    if (!log) return () => {};
    const el = document.createElement('div');
    el.className = 'm-msg agent';
    el.innerHTML = `<div class="m-msg-avatar">✦</div><div class="m-msg-bubble"><span class="m-msg-typing"><i></i><i></i><i></i></span></div>`;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return () => { try { el.remove(); } catch (e) {} };
  }

  async function respond(text, actions) {
    const remove = showTyping();
    await sleep(260 + Math.min(420, String(text).length * 3));
    remove();
    addMessage('agent', text, actions);
  }

  async function greet() {
    const text = 'Привет! Я офлайн-3D-агент ✦\nОпишите идею — соберу модель прямо на устройстве, без сети и VPN. Можно прикрепить фото, проверить модель для печати, сменить материал, упростить сетку или оживить её.\n\nНапример: «создай синий КАМАЗ с прицепом», «проверь для печати», «покрой золотом», «оживи: танец». Введите / для списка команд.';
    addMessage('agent', text, null, { noScroll: true });
  }

  function saveChat() { C.store.set(CHAT_KEY, chat); }

  function clearChat() {
    chat = [];
    const log = logEl();
    if (log) log.innerHTML = '';
    try { localStorage.removeItem(CHAT_KEY); } catch (e) {}
    greet();
  }

  // ------------------------------------------------------------ ГЕНЕРАЦИЯ ПО ТЕКСТУ
  function findBlueprint(prompt) {
    const gen = window.generateLocalParametricBlueprint;
    if (typeof gen !== 'function') return null;
    const style = (window.APP_STATE && window.APP_STATE.artStyle) || 'realistic';
    let bp = gen(prompt, style);
    if (bp) return { bp, matched: prompt };
    const cleaned = prompt.toLowerCase()
      .replace(/(пожалуйста|создай|сгенерируй|построй|собери|сделай|нарисуй|хочу|нужн[аоы]?|мне|давай|3d|3д|модель|модельку|объект|по описанию|в стиле|красив\w*|крут\w*)/g, ' ')
      .replace(/\s+/g, ' ').trim();
    if (cleaned && cleaned !== prompt.toLowerCase()) {
      bp = gen(cleaned, style);
      if (bp) return { bp, matched: cleaned };
    }
    const low = (prompt + ' ' + cleaned).toLowerCase();
    const hints = KNOWN_HINTS.slice();
    if (Array.isArray(window.EXTERNAL_MODELS_DB)) {
      window.EXTERNAL_MODELS_DB.forEach((item) => {
        if (Array.isArray(item.keywords)) item.keywords.forEach((k) => { if (typeof k === 'string' && k.length > 2) hints.push(k.toLowerCase()); });
      });
    }
    for (let i = 0; i < hints.length; i++) {
      const h = hints[i];
      if (low.includes(h)) {
        bp = gen(h, style);
        if (bp) return { bp, matched: h };
      }
    }
    return null;
  }

  async function replyNotFound(prompt) {
    const list = 'КАМАЗ/фура, внедорожник, дрон, ваза, кружка, гиперкар, истребитель, меч, гитара, а также танк, вертолёт, мотоцикл, лампа, дом, замок, корабль, самолёт, робот, дерево, цветок, стол, стул, фонарь, ракета, пицца.';
    await respond(
      `Во встроенной офлайн-базе нет точной заготовки для «${prompt}».\nДоступно: ${list}\nПопробуйте переформулировать запрос или откройте бесплатный ИИ-Мост (DeepSeek / Qwen) — он пришлёт параметрический чертёж, и приложение соберёт из него 3D.`,
      [
        { label: '🤖 Открыть ИИ-Мост', run: () => { const f = $('bridge-prompt-topic'); if (f) f.value = prompt; if (typeof window.toggleBridgeModal === 'function') window.toggleBridgeModal(true); } },
        { label: '🗂 Локальные ассеты', run: () => window.MeshyApp && window.MeshyApp.openTool('library') }
      ]
    );
  }

  async function createFromPrompt(prompt, opts) {
    const raw = String(prompt || '').trim();
    if (!raw) { await respond('Опишите, что создать — например: «синий КАМАЗ с прицепом» или «кружка».'); return false; }
    const st = window.APP_STATE || {};
    if (st.isGenerating) { await respond('Секунду — предыдущая генерация ещё идёт…'); return false; }
    if (typeof window.build3DModelFromBlueprint !== 'function' || typeof window.generateLocalParametricBlueprint !== 'function') {
      await respond('3D-генератор ещё не готов. Подождите пару секунд после загрузки страницы.');
      return false;
    }
    const found = findBlueprint(raw);
    if (!found) { await replyNotFound(raw); return false; }
    try {
      if (typeof window.pushUndoState === 'function') window.pushUndoState();
      if (typeof window.build3DModelFromBlueprint === 'function') window.build3DModelFromBlueprint(found.bp, false);
      if (typeof window.saveCurrentToSessionLibrary === 'function') window.saveCurrentToSessionLibrary('Агент');
      const tp = $('text-prompt-input');
      if (tp) tp.value = raw;
      const builtBp = (window.APP_STATE && window.APP_STATE.currentBlueprint) || found.bp;
      const name = builtBp.objectName || found.bp.objectName || '3D-модель';
      const partsCount = (builtBp.parts || []).length;
      const tris = $('stat-tris') ? $('stat-tris').textContent : '';
      const note = found.matched && found.matched.toLowerCase() !== raw.toLowerCase() ? `\nСобрано по офлайн-заготовке: «${found.matched}».` : '';
      const actions = [];
      if (window.innerWidth < 960) actions.push({ label: '👁 Просмотрщик', run: () => window.setMobileTab('viewport') });
      actions.push({ label: '🖨 Проверить печать', run: () => send('/print') });
      actions.push({ label: '💾 .GLB', run: () => { if (typeof window.exportGLB === 'function') window.exportGLB(); } });
      await respond(`Готово! «${name}» — ${partsCount} дет., ${tris} тр.${note}\nМодель собрана прямо на устройстве, без сети и сервера.`, actions);
      C.toast(`Модель «${name}» готова!`, 'success');
      return true;
    } catch (err) {
      await respond('Не получилось собрать модель: ' + (err && err.message ? err.message : 'ошибка'));
      return false;
    }
  }

  // ------------------------------------------------------------ ОТВЕТЫ ПО ПЕЧАТИ/ЭКСПОРТУ
  function printSummaryRep(rep) {
    const issues = [];
    if (rep.issues.open > 0) issues.push(`⚠ Открытых рёбер: ${rep.issues.open} — нужна сшивка (дыры).`);
    if (rep.issues.nonManifold > 0) issues.push(`⚠ Неманифолдных рёбер: ${rep.issues.nonManifold}.`);
    if (rep.issues.invertedParts > 0) issues.push(`⚠ Вывернутых деталей: ${rep.issues.invertedParts} — нормали внутрь.`);
    if (rep.issues.inconsistent > 0) issues.push(`⚠ Несогласованных рёбер: ${rep.issues.inconsistent}.`);
    if (rep.issues.thin) issues.push(`⚠ Тонкие стенки ≈ ${C.fmt(rep.issues.thicknessMM, 2)} мм (< 1.2 мм).`);
    if (!rep.issues.bedOk) issues.push(`⚠ Не влезает в стол ${rep.settings.bedX}×${rep.settings.bedY}×${rep.settings.bedZ} мм — нужно уменьшить или разделить.`);
    else if (rep.issues.bedRotated) issues.push('ℹ Влезает в стол только после поворота модели.');
    let verdictLine;
    if (rep.issues.open > 0 || rep.issues.nonManifold > 0 || rep.issues.invertedParts > 0) {
      verdictLine = 'Рекомендация: нажмите «Авто-исправить» — зашью дыры и разверну нормали, затем проверьте снова.';
    } else if (!rep.issues.bedOk) {
      verdictLine = 'Рекомендация: нажмите «Разделить на части» или «Вписать в стол» на вкладке «Печать».';
    } else {
      verdictLine = 'Можно печатать: экспортируйте .STL или .3MF в миллиметрах.';
    }
    return `🖨 Печат-анализ: ${rep.score}/100 — ${rep.verdict}.\n• Габариты: ${C.fmt(rep.dims.x)}×${C.fmt(rep.dims.y)}×${C.fmt(rep.dims.z)} мм\n• Объём: ${C.fmt(rep.volCm3, 2)} см³ · вес ≈ ${C.fmt(rep.weightG, 1)} г\n• Треугольников: ${C.fmt(rep.totalTris)}\n${issues.length ? issues.join('\n') + '\n' : '• Водонепроницаема, manifold, нормали в порядке.\n'}${verdictLine}`;
  }

  function printActions() {
    return [
      { label: '🩹 Авто-исправить', run: async () => { window.MeshyPrint.autoFix(); await replyPrint(window.MeshyPrint.lastReport); } },
      { label: '📐 STL', run: () => { window.MeshyPrint.exportSTL(); } },
      { label: '📦 3MF', run: () => { window.MeshyPrint.export3MF(); } },
      { label: '✂️ Разделить', run: async () => { const s = window.MeshyPrint.autoSplit(); if (s) await respond(`Раскладка готова: ${s.pieces} частей на ${s.plates.length} пластинах. ZIP со STL — кнопкой «STL по частям» на вкладке «Печать» или командой /split.`); } },
      { label: '🖨 Вкладка «Печать»', run: () => window.MeshyApp && window.MeshyApp.openTool('print') }
    ];
  }

  async function replyPrint(rep) {
    if (!rep) {
      await respond('Сначала создайте или загрузите 3D-модель, затем повторите проверку.', [{ label: '⚡ Быстрое создание', run: () => window.MeshyApp && window.MeshyApp.setMode('quick') }]);
      return;
    }
    await respond(printSummaryRep(rep), printActions());
  }

  async function exportGLBReply() {
    if (!C.hasModel()) { await respond('Сначала создайте или загрузите 3D-модель — потом экспортирую .GLB с PBR-материалами.'); return; }
    if (typeof window.exportGLB !== 'function') { await respond('Экспорт .GLB недоступен.'); return; }
    const removeTyping = showTyping();
    try {
      await window.exportGLB();
      removeTyping();
      await respond('Готово! Файл .GLB сохранён: геометрия, PBR-материалы и текстуры (albedo / normal / roughness) внутри одного файла.');
    } catch (err) {
      removeTyping();
      await respond('Ошибка экспорта .GLB: ' + (err && err.message ? err.message : 'неизвестная'));
    }
  }

  function helpText() {
    return 'Что я умею офлайн:\n• Текст → 3D: «создай синий КАМАЗ с прицепом», «робот», «ракета»\n• Фото → 3D: прикрепите снимок кнопкой «＋»\n• Печать: проверка замкнутости, manifold, нормалей, объёма, веса и стола; авто-исправление; разделение по пластинам\n• Материалы PBR и процедурные текстуры (albedo + normal + roughness)\n• Low Poly — упрощение сетки\n• Оживить: турнтейбл, прыжок, полёт, пульс, покачивание, ходьба, волна, танец\n• Экспорт: .GLB, .STL, .3MF, .OBJ и ZIP со STL по частям\n\nКоманды: /help /photo /print /fix /split /export /stl /3mf /pbr /lowpoly /animate /relief /clear\n\nМожно писать обычными словами: «покрась в золото», «сделай PBR-текстуру», «упрости сетку», «оживи: танец», «проверь для печати», «скачай STL».';
  }

  // ------------------------------------------------------------ КОМАНДЫ И ИНТЕНТЫ
  function applyMaterialPreset(key) {
    window.MeshyPBR.applyPreset(key);
    return `Материал «${window.MeshyPBR.PRESETS[key].label}» применён${window.APP_STATE && window.APP_STATE.selectedPartIndex >= 0 ? ' к выбранной детали' : ' ко всей модели'}.`;
  }

  function refineByText(text) {
    const inp = $('refine-input');
    if (!inp || typeof window.refineCurrent3DModel !== 'function') return false;
    inp.value = text;
    window.refineCurrent3DModel();
    return true;
  }

  async function handleCommand(text) {
    const m = /^\/([a-z0-9а-яё]+)\s*(.*)$/i.exec(text);
    const cmd = m ? m[1].toLowerCase() : '';
    const args = m && m[2] ? m[2].trim() : '';
    if (cmd === 'help' || cmd === 'start') { await respond(helpText(), [{ label: '⚡ Быстрое создание', run: () => window.MeshyApp && window.MeshyApp.setMode('quick') }]); return; }
    if (cmd === 'clear') { clearChat(); return; }
    if (cmd === 'photo') {
      if (window.MeshyApp) window.MeshyApp.openTool('photo');
      await respond('Открыл «Изображение». Нажмите «Щёлкните / Перетащите / Вставьте фото» и добавьте 1–5 снимков, затем «Собрать 3D» — или прикрепите фото прямо в чат кнопкой «＋».');
      return;
    }
    if (cmd === 'relief') {
      if (window.MeshyApp) window.MeshyApp.openTool('photo');
      try { if (typeof window.setScanMode === 'function') window.setScanMode('relief'); } catch (e) {}
      await respond('Включил режим «2.5D Рельеф». Загрузите фото (лучше портрет или логотип) и нажмите «Собрать 3D» — получится барельеф для печати.');
      return;
    }
    if (cmd === 'print') { await replyPrint(window.MeshyPrint.runCheck({ silent: true })); return; }
    if (cmd === 'fix') {
      if (!C.hasModel()) { await respond('Сначала создайте или загрузите 3D-модель.'); return; }
      const rep = window.MeshyPrint.autoFix();
      await replyPrint(rep);
      return;
    }
    if (cmd === 'split') {
      if (!C.hasModel()) { await respond('Сначала создайте или загрузите 3D-модель.'); return; }
      const split = window.MeshyPrint.autoSplit({ silent: true });
      if (!split) { await respond('Не удалось разделить модель — уменьшите размер или упростите форму.'); return; }
      await respond(`Разложил модель: ${split.pieces} частей на ${split.plates.length} пластинах (стол ${split.settings.bedX}×${split.settings.bedY}×${split.settings.bedZ} мм).\nКаждая часть проверена на влезание.`, [
        { label: '📦 STL по частям (ZIP)', run: () => window.MeshyPrint.exportSplitSTLs() },
        { label: '🖨 Вкладка «Печать»', run: () => window.MeshyApp && window.MeshyApp.openTool('print') }
      ]);
      return;
    }
    if (cmd === 'export' || cmd === 'glb') { await exportGLBReply(); return; }
    if (cmd === 'stl') { if (!C.hasModel()) { await respond('Сначала создайте 3D-модель.'); return; } window.MeshyPrint.exportSTL(); await respond('Экспортировал .STL в миллиметрах (Z-вверх) — файл скачан.'); return; }
    if (cmd === '3mf' || cmd === '3мф') { if (!C.hasModel()) { await respond('Сначала создайте 3D-модель.'); return; } window.MeshyPrint.export3MF(); await respond('Экспортировал .3MF для слайсера — файл скачан.'); return; }
    if (cmd === 'obj') { if (!C.hasModel()) { await respond('Сначала создайте 3D-модель.'); return; } window.MeshyPrint.exportOBJ(); await respond('Экспортировал .OBJ в миллиметрах.'); return; }
    if (cmd === 'pbr' || cmd === 'texture' || cmd === 'texture') {
      if (!C.hasModel()) { await respond('Сначала создайте 3D-модель.'); return; }
      const type = window.MeshyPBR.generateProcedural(args || undefined);
      await respond(type ? `Создал PBR-текстуру «${type}»: albedo, normal и roughness карты. Текстуры сохранятся в .GLB.` : 'Не удалось создать текстуру.');
      return;
    }
    if (cmd === 'lowpoly') {
      if (!C.hasModel()) { await respond('Сначала создайте 3D-модель.'); return; }
      window.MeshyPBR.lowPoly();
      await respond('Упростил сетку (Low Poly): грани стали плоскими, число треугольников уменьшилось.');
      return;
    }
    if (cmd === 'animate') {
      if (!C.hasModel()) { await respond('Сначала создайте 3D-модель.'); return; }
      const hit = ANIM_WORDS.find((a) => a.re.test(args));
      if (window.MeshyApp) window.MeshyApp.openTool('animate');
      if (hit) { window.MeshyAnim.start(hit.id); const p = window.MeshyAnim.PRESETS.find((x) => x.id === hit.id); await respond(`Запустил анимацию «${p ? p.label : hit.id}». На вкладке «Оживить» можно настроить скорость и амплитуду или записать видео.`); }
      else await respond('Открыл вкладку «Оживить». Выберите пресет: турнтейбл, прыжок, полёт, пульс, покачивание, ходьба, волна или танец.');
      return;
    }
    await respond(`Не знаю команду /${cmd}. Введите /help — там весь список.`);
  }

  async function process(text) {
    // 1) Команды
    if (/^\/[a-z0-9а-яё]+/i.test(text)) { await handleCommand(text); return; }

    // 2) Выбранный инструмент в селекторе
    const toolEl = $('agent-tool-select');
    const tool = toolEl ? toolEl.value : 'auto';
    if (tool !== 'auto') {
      toolEl.value = 'auto';
      if (tool === 'text') { await createFromPrompt(text); return; }
      if (tool === 'photo') { if (window.MeshyApp) window.MeshyApp.openTool('photo'); await respond('Открыл «Изображение». Загрузите фото и нажмите «Собрать 3D».'); return; }
      if (tool === 'print') { await replyPrint(window.MeshyPrint.runCheck({ silent: true })); return; }
      if (tool === 'texture') { const type = window.MeshyPBR.generateProcedural(); await respond(type ? `PBR-текстура «${type}» готова.` : 'Сначала создайте 3D-модель.'); return; }
      if (tool === 'animate') { if (window.MeshyApp) window.MeshyApp.openTool('animate'); await respond('Открыл вкладку «Оживить» — выберите движение.'); return; }
      if (tool === 'lowpoly') { window.MeshyPBR.lowPoly(); await respond('Low Poly применён.'); return; }
      if (tool === 'export') { await exportGLBReply(); return; }
    }

    const low = text.toLowerCase();
    const hasModel = C.hasModel();

    // 3) Приветствие / помощь
    if (/^(привет|здравствуй\w*|добрый\s+(день|вечер|утро)|хай|hello|hi|салют)[!.\s]*$/i.test(text.trim())) {
      await respond('Привет! Готов собирать 3D. Опишите, что создать, или введите /help — покажу все возможности.', [
        { label: '⚡ Примеры моделей', run: () => window.MeshyApp && window.MeshyApp.setMode('quick') },
        { label: '❓ Что ты умеешь?', run: () => send('/help') }
      ]);
      return;
    }
    if (/(что ты умеешь|твои возможности|помощь|команды|^help$|как пользоваться)/i.test(low)) {
      await respond(helpText(), [{ label: '⚡ Быстрое создание', run: () => window.MeshyApp && window.MeshyApp.setMode('quick') }]);
      return;
    }

    // 4) Экспорт (когда есть слово скачать/экспорт/файл)
    const wantsFile = /(скача|экспорт|сохран|выгруз|дай\s+файл|файл)/i.test(low);
    if (wantsFile && /(glb|stl|3mf|obj|zip|модел|файл)/i.test(low)) {
      if (/(3mf|3мф)/i.test(low)) { if (!hasModel) { await respond('Сначала создайте 3D-модель.'); return; } window.MeshyPrint.export3MF(); await respond('Экспортировал .3MF в миллиметрах — файл скачан.'); return; }
      if (/stl/i.test(low) && /(част|раздел|split)/i.test(low)) { window.MeshyPrint.autoSplit({ silent: true }); window.MeshyPrint.exportSplitSTLs(); await respond('Собрал ZIP со STL по частям и разложил по пластинам.'); return; }
      if (/stl/i.test(low)) { if (!hasModel) { await respond('Сначала создайте 3D-модель.'); return; } window.MeshyPrint.exportSTL(); await respond('Экспортировал .STL в миллиметрах (Z-вверх) — файл скачан.'); return; }
      if (/obj/i.test(low)) { if (!hasModel) { await respond('Сначала создайте 3D-модель.'); return; } window.MeshyPrint.exportOBJ(); await respond('Экспортировал .OBJ в миллиметрах.'); return; }
      await exportGLBReply();
      return;
    }

    // 5) Печать
    if (/(провер\w*\s+(модель\s+)?(для\s+)?печат|печат[ьи]|водонепрониц|замкнут|водонепроницаем|manifold|манифолд|слайсер|3d.?печат|подготов\w*\s+к\s+печат|проверь\s+сетк)/i.test(low)) {
      await replyPrint(window.MeshyPrint.runCheck({ silent: true }));
      return;
    }
    if (/(авто.?исправ|почин|исправ\w*\s+(сетк|модел|нормал|дыр)|зашей|залечи|выверн\w*\s+нормал)/i.test(low)) {
      if (!hasModel) { await respond('Сначала создайте 3D-модель.'); return; }
      const rep = window.MeshyPrint.autoFix();
      await replyPrint(rep);
      return;
    }
    if (/(раздел\w*|по частям|разрежь|нарезать|раскладк|пластин|split)/i.test(low)) {
      if (!hasModel) { await respond('Сначала создайте 3D-модель.'); return; }
      const split = window.MeshyPrint.autoSplit({ silent: true });
      if (!split) { await respond('Не удалось разделить модель.'); return; }
      await respond(`Разложил модель: ${split.pieces} частей на ${split.plates.length} пластинах.`, [
        { label: '📦 STL по частям (ZIP)', run: () => window.MeshyPrint.exportSplitSTLs() },
        { label: '🖨 Вкладка «Печать»', run: () => window.MeshyApp && window.MeshyApp.openTool('print') }
      ]);
      return;
    }

    // 6) Low Poly
    if (/(low.?poly|низкополигон|упрости|упростить|децимац|уменьши\s+(число\s+)?(полигон|треугольник)|меньше\s+полигон)/i.test(low)) {
      if (!hasModel) { await respond('Сначала создайте 3D-модель.'); return; }
      window.MeshyPBR.lowPoly();
      await respond('Готово: применил Low Poly (кластерное упрощение + плоские грани). Число треугольников уменьшилось.');
      return;
    }

    // 7) Анимация
    if (/(анимир|оживи|заставь|подвига|анимаци|танец|танц|прыг|пол[её]т|пульс|покач|ходьб|волн|вращ|крути|turntable|bounce|dance|sway)/i.test(low)) {
      if (!hasModel) { await respond('Сначала создайте 3D-модель, потом оживлю её.'); return; }
      const hit = ANIM_WORDS.find((a) => a.re.test(low));
      if (hit) {
        window.MeshyAnim.start(hit.id);
        const p = window.MeshyAnim.PRESETS.find((x) => x.id === hit.id);
        await respond(`Запустил анимацию «${p ? p.label : hit.id}» ✨ На вкладке «Оживить» можно настроить скорость, амплитуду, записать видео или кадр PNG.`, [
          { label: '🎬 Вкладка «Оживить»', run: () => window.MeshyApp && window.MeshyApp.openTool('animate') }
        ]);
      } else {
        if (window.MeshyApp) window.MeshyApp.openTool('animate');
        await respond('Открыл вкладку «Оживить». Доступны пресеты: турнтейбл, прыжок, полёт, пульс, покачивание, ходьба, волна, танец.');
      }
      return;
    }

    // 8) Явное редактирование материала/цвета (когда есть модель и глагол правки)
    const objHint = KNOWN_HINTS.some((h) => low.includes(h)) || /(машин|автомоб|авто\b)/i.test(low);
    const hardCreate = CREATE_RE.test(low) && objHint && !/(покрас|перекрас|примени|установи|назначь|замени\s+материал|отредактир|исправь)/i.test(low);
    if (hardCreate) { await createFromPrompt(text); return; }
    const matOrColor = MATERIAL_WORDS.some((m) => m.re.test(low)) || /(син|красн|зел[её]н|ж[её]лт|черн|чёрн|бел|оранж|фиолет|розов|голуб|бирюз|коричнев|цвет|оттенок)/i.test(low);
    const applyVerb = /(покрас|перекрас|покрой|примени|установи|назначь|замени\s+(материал|цвет|текстуру)|смени\s+(материал|цвет)|сделай|сделать|отредактир|исправ)/i.test(low);
    const hasEditVerb = EDIT_RE.test(low) || (applyVerb && matOrColor);
    if (hasModel && hasEditVerb) {
      const mat = MATERIAL_WORDS.find((m) => m.re.test(low));
      if (mat) { await respond(applyMaterialPreset(mat.key)); return; }
      if (/(pbr|текстур)/i.test(low)) {
        const type = window.MeshyPBR.generateProcedural();
        await respond(type ? `Создал PBR-текстуру «${type}» (albedo + normal + roughness).` : 'Не удалось создать текстуру.');
        return;
      }
      if (refineByText(text)) {
        const bp = window.APP_STATE && window.APP_STATE.currentBlueprint;
        await respond(`Правка применена к модели${bp && bp.objectName ? ' «' + bp.objectName + '»' : ''}: цвет/материал/поведение обновлены.`);
        return;
      }
    }

    // 9) Создание по описанию (если есть глагол создания или нет модели)
    if (CREATE_RE.test(low) || !hasModel) {
      await createFromPrompt(text);
      return;
    }

    // 10) Материал без глагола («золото», «карбон», «стекло»)
    const matOnly = MATERIAL_WORDS.find((m) => m.re.test(low));
    if (matOnly && low.length <= 40) { await respond(applyMaterialPreset(matOnly.key)); return; }
    if (/^(pbr|текстур\w*)/i.test(text.trim())) {
      const type = window.MeshyPBR.generateProcedural();
      await respond(type ? `Создал PBR-текстуру «${type}».` : 'Не удалось создать текстуру.');
      return;
    }

    // 11) Цвет / свободная правка
    if (hasModel && /(син|красн|зел[её]н|ж[её]лт|черн|чёрн|бел|оранж|фиолет|розов|голуб|бирюз|сер|коричнев|цвет|оттенок)/i.test(low)) {
      const was = window.APP_STATE && window.APP_STATE.currentBlueprint ? window.APP_STATE.currentBlueprint.objectName : '';
      if (refineByText(text)) { await respond(`Перекрасил модель${was ? ' «' + was + '»' : ''}. Если цвет не изменился — уточните: «покрась в синий» или выберите PBR-пресет на вкладке «Редактор».`); return; }
    }

    // 12) Фото
    if (/(фото|снимок|картинк|изображен|photo)/i.test(low)) {
      if (window.MeshyApp) window.MeshyApp.openTool('photo');
      await respond('Открыл «Изображение». Загрузите фото (или прикрепите его в чат кнопкой «＋») — соберу 3D прямо на устройстве.');
      return;
    }

    // 13) Свободная правка, если модель уже есть
    if (hasModel) {
      if (refineByText(text)) { await respond('Применил правку к текущей модели. Для точных команд используйте /help.'); return; }
    }

    // 14) Фолбэк — пробуем собрать по описанию ещё раз
    const before = hasModel;
    const ok = await createFromPrompt(text);
    if (!ok && before) {
      await respond('Уточните запрос: я понимаю команды /help, создание моделей («создай робота»), печать, материалы, анимацию и экспорт.');
    }
  }

  async function send(raw) {
    const input = $('agent-chat-input');
    const text = String(raw == null ? (input ? input.value : '') : raw).trim();
    if (!text) return;
    if (input && raw == null) { input.value = ''; autoGrow(input); }
    hideSlash();
    addMessage('user', text);
    if (busy) return;
    busy = true;
    try { await process(text); }
    catch (err) { await respond('Ошибка: ' + (err && err.message ? err.message : 'что-то пошло не так')); }
    finally { busy = false; }
  }

  // ------------------------------------------------------------ ВЛОЖЕНИЕ ФОТО В ЧАТ
  async function handleAttachFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => !f.type || f.type.startsWith('image/'));
    if (!files.length) return;
    const names = files.map((f) => f.name || 'фото').join(', ');
    addMessage('user', '📎 Фото: ' + names);
    const beforeBp = C.modelName();
    const beforeCount = (C.BR().partEntries || []).length;
    if (typeof window.handleFilesUpload === 'function') await window.handleFilesUpload(files);
    const count = (window.APP_STATE && window.APP_STATE.photos) ? window.APP_STATE.photos.length : 0;
    if (!count) { await respond('Не получилось прочитать фото. Попробуйте JPG, PNG или WebP.'); return; }
    if (typeof window.reconstruct3DFromPhotos !== 'function') { await respond('Модуль Фото→3D недоступен.'); return; }
    addMessage('agent', `Фото загружено (${count} шт.). Собираю 3D-модель на устройстве…`, null, { noStore: true });
    try {
      await window.reconstruct3DFromPhotos();
      // ждём завершения генерации (до 90 сек)
      let waited = 0;
      while (window.APP_STATE && window.APP_STATE.isGenerating && waited < 90000) { await sleep(300); waited += 300; }
      const nowCount = (C.BR().partEntries || []).length;
      const name = C.modelName();
      if (nowCount > 0 && (name !== beforeBp || nowCount !== beforeCount)) {
        await respond(`Готово! 3D-модель «${name}» собрана из фото.`, [
          { label: '🖨 Проверить печать', run: () => send('/print') },
          { label: '💾 .GLB', run: () => { if (typeof window.exportGLB === 'function') window.exportGLB(); } }
        ]);
      } else {
        await respond('Не удалось собрать 3D из фото. Попробуйте другое фото или выберите режим вручную на вкладке «Изображение» (Вращение / 3D-Скан / Рельеф).', [
          { label: '📸 Вкладка «Изображение»', run: () => window.MeshyApp && window.MeshyApp.openTool('photo') }
        ]);
      }
    } catch (err) {
      await respond('Ошибка сборки из фото: ' + (err && err.message ? err.message : 'неизвестная'));
    }
  }

  // ------------------------------------------------------------ SLASH-МЕНЮ / UI
  function hideSlash() {
    const menu = $('agent-slash-menu');
    if (menu) { menu.classList.add('hidden'); menu.innerHTML = ''; }
  }

  function showSlash(filter) {
    const menu = $('agent-slash-menu');
    if (!menu) return;
    const q = String(filter || '').toLowerCase();
    const items = SLASH.filter((s) => s.cmd.startsWith(q));
    if (!items.length) { hideSlash(); return; }
    menu.innerHTML = items.map((s) => `<button class="m-slash-item" data-cmd="${s.cmd}"><code>${s.cmd}</code><small>${esc(s.desc)}</small></button>`).join('');
    menu.classList.remove('hidden');
    menu.querySelectorAll('.m-slash-item').forEach((b) => {
      b.onclick = () => { const cmd = b.dataset.cmd; hideSlash(); send(cmd); };
    });
  }

  function autoGrow(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(110, Math.max(36, el.scrollHeight)) + 'px';
  }

  function toggleMic() {
    const btn = $('agent-mic-btn');
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { C.toast('Голосовой ввод не поддерживается этим браузером — используйте клавиатуру', 'warning'); return; }
    if (listening && recognition) { try { recognition.stop(); } catch (e) {} return; }
    try {
      recognition = new SR();
      recognition.lang = 'ru-RU';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onstart = () => { listening = true; if (btn) btn.classList.add('rec'); };
      recognition.onresult = (ev) => {
        try {
          const txt = ev.results[0][0].transcript || '';
          const input = $('agent-chat-input');
          if (input) { input.value = txt; autoGrow(input); }
          send();
        } catch (e) {}
      };
      recognition.onerror = (ev) => {
        const code = ev && ev.error;
        C.toast(code === 'not-allowed' ? 'Микрофон: нет разрешения в браузере' : 'Микрофон: не удалось распознать речь', 'warning');
      };
      recognition.onend = () => { listening = false; recognition = null; if (btn) btn.classList.remove('rec'); };
      recognition.start();
      C.toast('Слушаю… скажите запрос', 'info');
    } catch (e) {
      C.toast('Голосовой ввод недоступен: ' + (e && e.message ? e.message : 'ошибка'), 'warning');
    }
  }

  function init() {
    if (inited) return;
    const log = logEl();
    if (!log) return;
    inited = true;

    // восстановление истории
    const saved = C.store.get(CHAT_KEY, []);
    if (Array.isArray(saved) && saved.length) {
      chat = [];
      saved.slice(-20).forEach((m) => { if (m && (m.role === 'user' || m.role === 'agent') && m.text) addMessage(m.role, m.text, null, { noStore: true, noScroll: true }); });
      chat = saved.slice(-40);
    }
    if (!chat.length) greet();

    // подсказки под чатом
    const suggest = $('agent-chat-suggest');
    if (suggest) {
      const ideas = ['Создай синий КАМАЗ с прицепом', 'Проверь модель для печати', 'Покрой модель золотом', 'Оживи: танец'];
      suggest.innerHTML = ideas.map((t) => `<button class="m-chip" data-idea="${esc(t)}">${esc(t)}</button>`).join('');
      suggest.querySelectorAll('[data-idea]').forEach((b) => { b.onclick = () => send(b.dataset.idea); });
    }

    const input = $('agent-chat-input');
    if (input) {
      input.addEventListener('input', () => {
        autoGrow(input);
        const v = input.value;
        if (/^\/[a-z0-9а-яё]*$/i.test(v.trim()) && !/\s/.test(v.trim())) showSlash(v.trim()); else hideSlash();
      });
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); hideSlash(); send(); }
        else if (ev.key === 'Escape') hideSlash();
      });
    }
    const sendBtn = $('agent-send-btn');
    if (sendBtn) sendBtn.onclick = () => send();
    const micBtn = $('agent-mic-btn');
    if (micBtn) micBtn.onclick = toggleMic;
    const attachBtn = $('agent-attach-btn');
    const photoInput = $('agent-photo-input');
    if (attachBtn && photoInput) {
      attachBtn.onclick = () => photoInput.click();
      photoInput.onchange = async () => {
        const files = Array.from(photoInput.files || []);
        photoInput.value = '';
        if (files.length) await handleAttachFiles(files);
      };
    }
    // завершённое создание из чата всегда сохраняет чат
    saveChat();
  }

  window.MeshyAgent = {
    init, send, createFromPrompt, clearChat, handleAttachFiles, handleCommand,
    helpText, showSlash, hideSlash, SLASH
  };
})();
