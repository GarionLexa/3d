/* =========================================================================
   MeshyAnim — офлайн-пресеты анимации модели (вкладка «Оживить»)
   Работает поверх штатного цикла animate(): вызывается из MeshyApp.onFrame.
   ========================================================================= */
(function () {
  'use strict';

  const C = window.MeshyCore;
  const $ = C.$, ST = C.ST, BR = C.BR, clamp = C.clamp;

  const PRESETS = [
    { id: 'turntable', ico: '🔄', label: 'Турнтейбл' },
    { id: 'bounce',    ico: '🏀', label: 'Прыжок' },
    { id: 'float',     ico: '🪁', label: 'Полёт' },
    { id: 'pulse',     ico: '💓', label: 'Пульс' },
    { id: 'sway',      ico: '🍃', label: 'Покачивание' },
    { id: 'walk',      ico: '🚶', label: 'Ходьба' },
    { id: 'wave',      ico: '👋', label: 'Волна' },
    { id: 'dance',     ico: '💃', label: 'Танец' }
  ];

  let active = null;
  let phase = 0;
  let speed = 1;
  let amp = 1;
  let baseRoot = null; // { uuid, pos, rot, scale }
  let bound = false;

  function getRoot() {
    const root = BR().modelGroup;
    return root && root.isObject3D ? root : null;
  }

  function captureBase(root) {
    if (baseRoot && baseRoot.uuid === root.uuid) return;
    baseRoot = {
      uuid: root.uuid,
      pos: root.position.clone(),
      rot: root.rotation.clone(),
      scale: root.scale.clone()
    };
  }

  function readSliders() {
    const sEl = $('anim-preset-speed'), aEl = $('anim-preset-amp');
    speed = sEl ? clamp(parseFloat(sEl.value) || 1, 0.1, 4) : 1;
    amp = aEl ? clamp(parseFloat(aEl.value) || 1, 0.1, 3) : 1;
    const sv = $('val-anim-preset-speed'), av = $('val-anim-preset-amp');
    if (sv) sv.textContent = speed.toFixed(1) + 'x';
    if (av) av.textContent = amp.toFixed(1);
  }

  function renderCards() {
    const grid = $('anim-preset-grid');
    if (!grid) return;
    grid.innerHTML = PRESETS.map((p) => `
      <button class="m-anim-card${active === p.id ? ' active' : ''}" data-anim="${p.id}" onclick="MeshyAnim.start('${p.id}')">
        <span class="ico">${p.ico}</span><span>${p.label}</span>
      </button>`).join('');
  }

  function bind() {
    if (bound) return;
    bound = true;
    readSliders();
    renderCards();
    const sEl = $('anim-preset-speed'), aEl = $('anim-preset-amp');
    if (sEl) sEl.addEventListener('input', () => { readSliders(); });
    if (aEl) aEl.addEventListener('input', () => { readSliders(); });
  }

  function start(id) {
    bind();
    if (!C.hasModel()) { C.toast('Сначала создайте или загрузите 3D-модель', 'warning'); return; }
    const root = getRoot();
    if (!root) { C.toast('Сцена ещё не готова', 'warning'); return; }
    if (id && !PRESETS.some((p) => p.id === id)) id = null;
    if (id && id === active) {
      // повторное нажатие перезапускает пресет с начала
      phase = 0;
    } else {
      active = id || active || 'turntable';
      phase = 0;
    }
    readSliders();
    captureBase(root);
    renderCards();
    const preset = PRESETS.find((p) => p.id === active);
    if (preset && ST().activeTab !== 'animate') {
      // запуск из чата: просто сообщаем, вкладку не переключаем
    }
    if (preset) C.toast(`Анимация: ${preset.label}`, 'success');
  }

  function stop(silent) {
    const root = getRoot();
    if (root && baseRoot && baseRoot.uuid === root.uuid) {
      root.position.copy(baseRoot.pos);
      root.rotation.copy(baseRoot.rot);
      root.scale.copy(baseRoot.scale);
    }
    C.entries().forEach((e) => {
      if (!e || !e.mesh) return;
      if (e.basePosition) e.mesh.position.copy(e.basePosition);
      if (e.baseRotation) e.mesh.rotation.copy(e.baseRotation);
      if (e.baseScale) e.mesh.scale.copy(e.baseScale);
    });
    const was = active;
    active = null;
    baseRoot = null;
    renderCards();
    if (!silent && was) C.toast('Анимация остановлена', 'info');
  }

  function reset() {
    active = null;
    phase = 0;
    baseRoot = null;
    renderCards();
  }

  // Вызывается из MeshyApp.onFrame после штатного animate() и до renderer.render()
  function tick(delta) {
    if (!active) return;
    const root = getRoot();
    if (!root) return;
    if (!baseRoot || baseRoot.uuid !== root.uuid) captureBase(root);
    const dt = Math.min(Number(delta) || 0.016, 0.06);
    phase += dt * speed;
    const t = phase, a = amp;
    const base = baseRoot;
    const ents = C.entries();

    // сброс корня к исходному состоянию перед применением пресета
    root.position.copy(base.pos);
    root.rotation.copy(base.rot);
    root.scale.copy(base.scale);

    switch (active) {
      case 'turntable':
        root.rotation.y = base.rot.y + t * 0.9;
        break;
      case 'bounce': {
        const h = Math.abs(Math.sin(t * 3.1));
        root.position.y = base.pos.y + h * 0.34 * a;
        const sq = 1 + (h - 0.5) * 0.1 * a;
        const flat = 1 / Math.sqrt(Math.max(0.3, sq));
        root.scale.set(base.scale.x * flat, base.scale.y * sq, base.scale.z * flat);
        break;
      }
      case 'float':
        root.position.y = base.pos.y + Math.sin(t * 1.7) * 0.16 * a + 0.1 * a;
        root.rotation.z = base.rot.z + Math.sin(t * 0.9) * 0.05 * a;
        root.rotation.x = base.rot.x + Math.cos(t * 1.3) * 0.03 * a;
        ents.forEach((e, i) => { e.mesh.position.y += Math.sin(t * 2.1 + i) * 0.022 * a; });
        break;
      case 'pulse': {
        const s = 1 + Math.sin(t * 3.2) * 0.07 * a;
        root.scale.set(base.scale.x * s, base.scale.y * s, base.scale.z * s);
        break;
      }
      case 'sway':
        root.rotation.z = base.rot.z + Math.sin(t * 1.9) * 0.14 * a;
        root.rotation.x = base.rot.x + Math.sin(t * 1.2) * 0.05 * a;
        root.position.y = base.pos.y + Math.abs(Math.sin(t * 1.9)) * 0.03 * a;
        break;
      case 'walk':
        root.position.y = base.pos.y + Math.abs(Math.sin(t * 9)) * 0.05 * a;
        root.rotation.z = base.rot.z + Math.sin(t * 9) * 0.025 * a;
        ents.forEach((e, i) => {
          const isWheel = e.part && (e.part.type === 'torus' || /колес|wheel/i.test(e.part.name || ''));
          if (isWheel) {
            e.mesh.rotation.x = e.baseRotation.x + t * 8;
          } else {
            const ph = Math.sin(t * 9 + (i % 2 ? Math.PI : 0));
            e.mesh.position.y += Math.max(0, ph) * 0.05 * a;
            e.mesh.rotation.x = e.baseRotation.x + ph * 0.14 * a;
          }
        });
        break;
      case 'wave':
        root.rotation.z = base.rot.z + Math.sin(t * 1.5) * 0.07 * a;
        root.rotation.y = base.rot.y + Math.sin(t * 0.8) * 0.25 * a;
        ents.forEach((e, i) => {
          const ph = Math.sin(t * 3 + i * 0.7);
          e.mesh.rotation.z = e.baseRotation.z + ph * 0.09 * a;
          e.mesh.position.y += ph * 0.025 * a;
        });
        break;
      case 'dance':
        root.position.y = base.pos.y + Math.abs(Math.sin(t * 4.2)) * 0.12 * a;
        root.rotation.y = base.rot.y + Math.sin(t * 2.1) * 0.4 * a;
        root.rotation.z = base.rot.z + Math.sin(t * 4.2) * 0.08 * a;
        ents.forEach((e, i) => {
          e.mesh.rotation.y = e.baseRotation.y + Math.sin(t * 6.3 + i * 1.3) * 0.22 * a;
          e.mesh.rotation.z = e.baseRotation.z + Math.cos(t * 6.3 + i) * 0.08 * a;
          e.mesh.position.y += Math.abs(Math.sin(t * 6.3 + i * 0.8)) * 0.045 * a;
        });
        break;
      default:
        break;
    }
  }

  function recordVideo() {
    if (typeof window.record3DVideo === 'function') { window.record3DVideo(); return; }
    C.toast('Запись видео недоступна в этом браузере', 'warning');
  }

  function snapshot() {
    if (typeof window.exportPNGSnapshot === 'function') { window.exportPNGSnapshot(); return; }
    const r = BR().renderer, s = BR().scene, cam = BR().camera;
    if (!r || !s || !cam) { C.toast('Сцена ещё не готова', 'warning'); return; }
    r.render(s, cam);
    const url = r.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url; a.download = C.sanitize(C.modelName()) + '.png'; a.click();
  }

  window.MeshyAnim = { PRESETS, bind, start, stop, reset, tick, recordVideo, snapshot, get active() { return active; } };
})();
