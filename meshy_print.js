/* =========================================================================
   MeshyPrint — офлайн-подготовка к 3D-печати: анализ сетки (замкнутость,
   manifold, нормали, объём/вес/габариты, тонкие стенки), авто-исправление
   (сшивание дыр, ориентация), разделение и раскладка по пластинам стола.
   Экспорт (.STL/.OBJ/.3MF/ZIP) — в meshy_export.js (расширяет MeshyPrint).
   ========================================================================= */
(function () {
  'use strict';

  const C = window.MeshyCore;
  const $ = C.$, ST = C.ST, T3 = C.T3, clamp = C.clamp, fmt = C.fmt;

  const MATERIALS = {
    pla:   { label: 'PLA',   density: 1.24 },
    petg:  { label: 'PETG',  density: 1.27 },
    abs:   { label: 'ABS',   density: 1.04 },
    resin: { label: 'Фотополимер', density: 1.18 }
  };

  let lastReport = null;
  let lastSplit = null;
  let bound = false;

  function getSettings() {
    const num = (id, def) => {
      const el = $(id);
      const v = el ? parseFloat(el.value) : NaN;
      return Number.isFinite(v) && v > 0 ? v : def;
    };
    const matEl = $('print-material'), infEl = $('print-infill');
    return {
      bedX: num('print-bed-x', 220),
      bedY: num('print-bed-y', 220),
      bedZ: num('print-bed-z', 250),
      material: matEl ? matEl.value : 'pla',
      infill: clamp(num('print-infill', 20), 5, 100),
      targetMM: clamp(num('print-size-slider', 100), 10, 1000)
    };
  }

  // ------------------------------------------------------------- ТОПОЛОГИЯ
  const EDGE_BASE = 1e7;

  function analyzeTris(tris) {
    const triCount = Math.floor(tris.length / 9);
    const bounds = C.boundsOfTris(tris);
    const eps = Math.max(bounds.diag * 1e-4, 1e-6);
    const inv = 1 / eps;
    const weld = new Map();
    let weldCount = 0;
    const dir = new Map();
    let volume = 0, area = 0, degenerate = 0;
    const minArea = Math.max(bounds.diag * bounds.diag * 1e-11, 1e-14);
    const ids = [0, 0, 0];
    for (let t = 0; t < triCount; t++) {
      const i = t * 9;
      const ax = tris[i], ay = tris[i + 1], az = tris[i + 2];
      const bx = tris[i + 3], by = tris[i + 4], bz = tris[i + 5];
      const cx = tris[i + 6], cy = tris[i + 7], cz = tris[i + 8];
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const a = 0.5 * Math.hypot(nx, ny, nz);
      area += a;
      if (a < minArea) degenerate++;
      volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
      const xs = [ax, bx, cx], ys = [ay, by, cy], zs = [az, bz, cz];
      for (let k = 0; k < 3; k++) {
        const key = Math.round(xs[k] * inv) + ',' + Math.round(ys[k] * inv) + ',' + Math.round(zs[k] * inv);
        let id = weld.get(key);
        if (id === undefined) { id = weldCount++; weld.set(key, id); }
        ids[k] = id;
      }
      if (ids[0] !== ids[1] && ids[1] !== ids[2] && ids[2] !== ids[0]) {
        for (let k = 0; k < 3; k++) {
          const key = ids[k] * EDGE_BASE + ids[(k + 1) % 3];
          dir.set(key, (dir.get(key) || 0) + 1);
        }
      }
    }
    let open = 0, nonManifold = 0, inconsistent = 0;
    const counted = new Set();
    for (const [key, cnt] of dir) {
      const a = Math.floor(key / EDGE_BASE), b = key % EDGE_BASE;
      const pairKey = a < b ? key : b * EDGE_BASE + a;
      if (counted.has(pairKey)) continue;
      counted.add(pairKey);
      const rev = dir.get(b * EDGE_BASE + a) || 0;
      const total = cnt + rev;
      if (total === 1) open++;
      else if (total > 2) nonManifold++;
      else if (cnt === 2 || rev === 2) inconsistent++;
    }
    return { triCount, bounds, open, nonManifold, inconsistent, volume, area, degenerate, vertices: weldCount };
  }

  function analyzeModel(settings) {
    if (!C.hasModel()) return null;
    C.updateWorld();
    const list = C.entries();
    if (!list.length) return null;
    const partsTris = [];
    let open = 0, nonManifold = 0, inconsistent = 0, degenerate = 0, volume = 0, area = 0;
    let invertedParts = 0, openParts = 0, totalTris = 0;
    const perEntry = [];
    list.forEach((entry) => {
      const tris = C.worldTriangles(entry);
      if (!tris.length) return;
      const st = analyzeTris(tris);
      partsTris.push(tris);
      totalTris += st.triCount;
      open += st.open; nonManifold += st.nonManifold; inconsistent += st.inconsistent; degenerate += st.degenerate;
      volume += st.volume; area += st.area;
      if (st.volume < 0) invertedParts++;
      if (st.open > 0) openParts++;
      perEntry.push({ name: entry.part.name || ('Деталь ' + (entry.index + 1)), st });
    });
    if (!partsTris.length) return null;
    let totalLen = 0;
    partsTris.forEach((t) => { totalLen += t.length; });
    const all = new Float32Array(totalLen);
    let off = 0;
    partsTris.forEach((t) => { all.set(t, off); off += t.length; });

    const bounds = C.boundsOfTris(all);
    const maxDim = bounds.maxDim || 1;
    const scale = settings.targetMM / maxDim;
    const dims = { x: bounds.size.x * scale, y: bounds.size.y * scale, z: bounds.size.z * scale };
    const absVolUnits = Math.abs(volume);
    const volCm3 = absVolUnits * scale * scale * scale / 1000;
    const mat = MATERIALS[settings.material] || MATERIALS.pla;
    const fill = settings.infill >= 100 ? 1 : Math.min(1, 0.25 + 0.75 * settings.infill / 100);
    const weightG = volCm3 * mat.density * fill;
    const areaMM = area * scale * scale;
    const thicknessMM = areaMM > 0 ? (2 * absVolUnits * scale * scale * scale) / areaMM : 0;

    // Проверка ориентации по столу (6 вариантов поворота модели)
    const axes = [dims.x, dims.y, dims.z];
    const bed = [settings.bedX, settings.bedY, settings.bedZ];
    const perms = [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 0, 1], [1, 2, 0], [2, 1, 0]];
    const fits = (p) => axes[p[0]] <= bed[0] + 0.05 && axes[p[1]] <= bed[1] + 0.05 && axes[p[2]] <= bed[2] + 0.05;
    const upright = fits([0, 1, 2]);
    let fit = { ok: upright, rotated: false, perm: [0, 1, 2], any: upright };
    if (!upright) {
      for (let i = 1; i < perms.length; i++) {
        if (fits(perms[i])) { fit = { ok: true, rotated: true, perm: perms[i], any: true }; break; }
      }
    }

    const thin = thicknessMM > 0 && thicknessMM < 1.2;
    const issues = {
      open, nonManifold, inconsistent, invertedParts, degenerate, openParts,
      thin, thicknessMM, bedOk: fit.ok, bedRotated: fit.rotated, upright
    };

    let score = 100;
    if (open > 0) score -= 25;
    if (nonManifold > 0) score -= 20;
    if (inconsistent > 0) score -= 12;
    if (invertedParts > 0) score -= 20;
    if (degenerate > 0) score -= 5;
    if (thin) score -= 10;
    if (!fit.ok) score -= 20; else if (fit.rotated) score -= 4;
    score = clamp(Math.round(score), 0, 100);
    const verdict = score >= 85 ? 'Готово к печати' : (score >= 60 ? 'Почти готово' : 'Нужна подготовка');

    const checks = [];
    checks.push(open > 0 ? {
      level: 'fail', title: 'Замкнутость (watertight)',
      desc: `Открытых рёбер: ${fmt(open)} (деталей с дырами: ${openParts}). Нажмите «Авто-исправить» — дыры затянутся.`
    } : { level: 'ok', title: 'Замкнутость (watertight)', desc: 'Сетка герметична — открытых рёбер нет.' });

    checks.push(nonManifold > 0 ? {
      level: 'fail', title: 'Manifold-геометрия',
      desc: `Неманифолдных рёбер: ${fmt(nonManifold)} (ребро принадлежит 3+ граням). Слайсер может ошибиться.`
    } : { level: 'ok', title: 'Manifold-геометрия', desc: 'Неманифолдных рёбер нет.' });

    if (invertedParts > 0 || inconsistent > 0) {
      checks.push({
        level: 'fail', title: 'Ориентация нормалей',
        desc: `${invertedParts > 0 ? `Вывернутых деталей: ${invertedParts}. ` : ''}${inconsistent > 0 ? `Несогласованных рёбер: ${fmt(inconsistent)}. ` : ''}«Авто-исправить» развернёт нормали наружу.`
      });
    } else {
      checks.push({ level: 'ok', title: 'Ориентация нормалей', desc: 'Нормали направлены наружу и согласованы.' });
    }

    checks.push({
      level: 'ok', title: 'Объём и вес',
      desc: `Объём ${fmt(volCm3, 2)} см³ · вес ≈ ${fmt(weightG, 1)} г (${mat.label}, заполнение ${settings.infill}%).`
    });

    if (!fit.ok) {
      checks.push({
        level: 'fail', title: 'Габариты и стол',
        desc: `${fmt(dims.x)}×${fmt(dims.y)}×${fmt(dims.z)} мм не влезает в стол ${settings.bedX}×${settings.bedY}×${settings.bedZ} мм. Уменьшите размер или нажмите «Разделить на части».`
      });
    } else if (fit.rotated) {
      checks.push({
        level: 'warn', title: 'Габариты и стол',
        desc: `${fmt(dims.x)}×${fmt(dims.y)}×${fmt(dims.z)} мм влезает только после поворота модели (лежа). Поверните её в слайсере или уменьшите размер.`
      });
    } else {
      checks.push({
        level: 'ok', title: 'Габариты и стол',
        desc: `${fmt(dims.x)}×${fmt(dims.y)}×${fmt(dims.z)} мм — помещается в стол ${settings.bedX}×${settings.bedY}×${settings.bedZ} мм.`
      });
    }

    checks.push(thin ? {
      level: 'warn', title: 'Тонкие стенки',
      desc: `Оценка минимальной толщины ≈ ${fmt(thicknessMM, 2)} мм — меньше 1.2 мм, возможны пропуски при печати.`
    } : {
      level: 'ok', title: 'Тонкие стенки',
      desc: `Оценка минимальной толщины ≈ ${fmt(thicknessMM, 1)} мм — печатается уверенно.`
    });

    if (degenerate > 0) {
      checks.push({ level: 'warn', title: 'Вырожденные грани', desc: `Нулевых/микроскопических треугольников: ${fmt(degenerate)} — обычно не мешают, слайсер их отбросит.` });
    }

    return {
      settings, totalTris, bounds, maxDim, scale, trisMM: null,
      dims, volCm3, weightG, fill, density: mat.density, thicknessMM, fit, issues, checks,
      score, verdict, bad: score < 75 || !fit.ok || open > 0 || nonManifold > 0 || invertedParts > 0,
      worldTris: all, perEntry
    };
  }

  // ------------------------------------------------------------- ОТЧЁТ В UI
  function renderReport(rep) {
    const checksEl = $('print-checks'), metricsEl = $('print-metrics'), pill = $('print-score-pill'), empty = $('print-report-empty');
    if (!checksEl || !metricsEl) return;
    if (empty) empty.classList.add('hidden');
    checksEl.innerHTML = rep.checks.map((c) => {
      const ic = c.level === 'ok' ? '✓' : (c.level === 'warn' ? '!' : '✕');
      return `<div class="m-check ${c.level}"><span class="ic">${ic}</span><div><b>${C.esc(c.title)}</b><span>${C.esc(c.desc)}</span></div></div>`;
    }).join('');
    const m = [
      ['Габариты', `${fmt(rep.dims.x)}×${fmt(rep.dims.y)}×${fmt(rep.dims.z)} мм`],
      ['Объём', `${fmt(rep.volCm3, 2)} см³`],
      ['Вес', `≈ ${fmt(rep.weightG, 1)} г`],
      ['Стенка', `${fmt(rep.thicknessMM, 1)} мм`],
      ['Треугольники', fmt(rep.totalTris)],
      ['Готовность', `${rep.score} / 100`]
    ];
    metricsEl.innerHTML = m.map(([k, v]) => `<div class="m-metric"><b>${C.esc(v)}</b><span>${C.esc(k)}</span></div>`).join('');
    metricsEl.classList.remove('hidden');
    if (pill) {
      pill.textContent = `${rep.score} / 100 · ${rep.verdict}`;
      pill.className = 'pill' + (rep.bad ? '' : ' green');
      pill.style.color = rep.bad ? '#ff9fb5' : '';
      pill.style.borderColor = rep.bad ? 'rgba(255,122,153,.45)' : '';
    }
  }

  function runCheck(opts) {
    bind();
    const settings = getSettings();
    const rep = analyzeModel(settings);
    if (!rep) {
      if (!opts || !opts.silent) C.toast('Сначала создайте или загрузите 3D-модель', 'warning');
      lastReport = null;
      return null;
    }
    lastReport = rep;
    renderReport(rep);
    if (!opts || !opts.silent) {
      C.toast(rep.bad ? `Проверка: ${rep.verdict} (${rep.score}/100)` : `Проверка пройдена: ${rep.verdict} (${rep.score}/100)`, rep.bad ? 'warning' : 'success');
    }
    return rep;
  }

  // ---------------------------------------------------- АВТО-ИСПРАВЛЕНИЕ СЕТКИ
  function fixEntryGeometry(entry) {
    const THREE = T3();
    const geo = entry.mesh && entry.mesh.geometry;
    const posAttr = geo && geo.attributes && geo.attributes.position;
    if (!posAttr) return null;
    const vCount = posAttr.count;
    const P = new Float32Array(vCount * 3);
    let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < vCount; i++) {
      const x = posAttr.getX(i), y = posAttr.getY(i), z = posAttr.getZ(i);
      P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const diag = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) || 1;
    const q = 1 / Math.max(diag * 1e-4, 1e-6);
    const weld = new Map(); const weldRep = []; const vWeld = new Int32Array(vCount);
    for (let i = 0; i < vCount; i++) {
      const key = Math.round(P[i * 3] * q) + ',' + Math.round(P[i * 3 + 1] * q) + ',' + Math.round(P[i * 3 + 2] * q);
      let id = weld.get(key);
      if (id === undefined) { id = weldRep.length; weld.set(key, id); weldRep.push(i); }
      vWeld[i] = id;
    }
    const srcIdx = geo.index;
    const triCount = Math.floor((srcIdx ? srcIdx.count : vCount) / 3);
    const index = new Uint32Array(triCount * 3);
    for (let i = 0; i < index.length; i++) index[i] = srcIdx ? srcIdx.getX(i) : i;

    C.updateWorld();
    const me = entry.mesh.matrixWorld.elements;
    const det = me[0] * (me[5] * me[10] - me[6] * me[9]) - me[4] * (me[1] * me[10] - me[2] * me[9]) + me[8] * (me[1] * me[6] - me[2] * me[5]);
    let localVol = 0;
    for (let t = 0; t < triCount; t++) {
      const ia = index[t * 3], ib = index[t * 3 + 1], ic = index[t * 3 + 2];
      const ax = P[ia * 3], ay = P[ia * 3 + 1], az = P[ia * 3 + 2];
      const bx = P[ib * 3], by = P[ib * 3 + 1], bz = P[ib * 3 + 2];
      const cx = P[ic * 3], cy = P[ic * 3 + 1], cz = P[ic * 3 + 2];
      localVol += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    }
    let flipped = false;
    if (localVol * det < 0) {
      for (let t = 0; t < triCount; t++) {
        const tmp = index[t * 3 + 1]; index[t * 3 + 1] = index[t * 3 + 2]; index[t * 3 + 2] = tmp;
      }
      flipped = true;
    }

    const dir = new Map();
    const ids = [0, 0, 0];
    for (let t = 0; t < triCount; t++) {
      ids[0] = vWeld[index[t * 3]]; ids[1] = vWeld[index[t * 3 + 1]]; ids[2] = vWeld[index[t * 3 + 2]];
      if (ids[0] === ids[1] || ids[1] === ids[2] || ids[2] === ids[0]) continue;
      for (let k = 0; k < 3; k++) {
        const key = ids[k] * EDGE_BASE + ids[(k + 1) % 3];
        dir.set(key, (dir.get(key) || 0) + 1);
      }
    }
    const nextMap = new Map();
    for (const [key, cnt] of dir) {
      const a = Math.floor(key / EDGE_BASE), b = key % EDGE_BASE;
      if (cnt !== 1) continue;
      if ((dir.get(b * EDGE_BASE + a) || 0) !== 0) continue;
      if (!nextMap.has(a)) nextMap.set(a, []);
      nextMap.get(a).push(b);
    }
    const used = new Set();
    const loops = [];
    for (const [key, cnt] of dir) {
      const a = Math.floor(key / EDGE_BASE), b = key % EDGE_BASE;
      if (cnt !== 1 || (dir.get(b * EDGE_BASE + a) || 0) !== 0) continue;
      if (used.has(key)) continue;
      const loop = [a];
      let cur = a, nxt = b, guard = 0, closed = false;
      while (guard++ < 200000) {
        const ekey = cur * EDGE_BASE + nxt;
        if (used.has(ekey)) break;
        used.add(ekey);
        if (nxt === a) { closed = true; break; }
        loop.push(nxt);
        const outs = nextMap.get(nxt);
        let nb = null;
        if (outs) for (let z = 0; z < outs.length; z++) { if (!used.has(nxt * EDGE_BASE + outs[z])) { nb = outs[z]; break; } }
        if (nb === null) break;
        cur = nxt; nxt = nb;
      }
      if (closed && loop.length >= 3) loops.push(loop);
    }

    const holeCount = loops.length;
    if (!flipped && !holeCount) return { flipped: 0, holes: 0, tris: 0 };

    if (!holeCount) {
      geo.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
      geo.computeVertexNormals();
      if (geo.index) geo.index.needsUpdate = true;
      entry.originalUV = geo.attributes.uv ? geo.attributes.uv.clone() : null;
      return { flipped: 1, holes: 0, tris: 0 };
    }

    const extra = holeCount;
    const newP = new Float32Array(P.length + extra * 3);
    newP.set(P, 0);
    const uvAttr = geo.attributes.uv || null;
    const newUv = uvAttr ? new Float32Array(vCount * 2 + extra * 2) : null;
    if (uvAttr) for (let i = 0; i < vCount; i++) { newUv[i * 2] = uvAttr.getX(i); newUv[i * 2 + 1] = uvAttr.getY(i); }
    const colAttr = geo.attributes.color || null;
    const newCol = colAttr ? new Float32Array((vCount + extra) * 3) : null;
    if (colAttr) for (let i = 0; i < vCount; i++) {
      newCol[i * 3] = colAttr.getX(i); newCol[i * 3 + 1] = colAttr.getY(i); newCol[i * 3 + 2] = colAttr.getZ ? colAttr.getZ(i) : 0;
    }
    const outIndex = [];
    let nextVert = vCount;
    loops.forEach((loopIds) => {
      const reps = loopIds.map((id) => weldRep[id]);
      const n = reps.length;
      let cx = 0, cy = 0, cz = 0, cu = 0, cv = 0, cr = 0, cg = 0, cb = 0;
      reps.forEach((r) => {
        cx += P[r * 3]; cy += P[r * 3 + 1]; cz += P[r * 3 + 2];
        if (uvAttr) { cu += uvAttr.getX(r); cv += uvAttr.getY(r); }
        if (colAttr) { cr += colAttr.getX(r); cg += colAttr.getY(r); cb += colAttr.getZ ? colAttr.getZ(r) : 0; }
      });
      const ci = nextVert++;
      newP[ci * 3] = cx / n; newP[ci * 3 + 1] = cy / n; newP[ci * 3 + 2] = cz / n;
      if (newUv) { newUv[ci * 2] = cu / n; newUv[ci * 2 + 1] = cv / n; }
      if (newCol) { newCol[ci * 3] = cr / n; newCol[ci * 3 + 1] = cg / n; newCol[ci * 3 + 2] = cb / n; }
      for (let k = 0; k < n; k++) outIndex.push(ci, reps[(k + 1) % n], reps[k]);
    });
    const newIndex = new Uint32Array(index.length + outIndex.length);
    newIndex.set(index, 0);
    newIndex.set(outIndex, index.length);
    const nGeo = new THREE.BufferGeometry();
    nGeo.setAttribute('position', new THREE.BufferAttribute(newP, 3));
    if (newUv) nGeo.setAttribute('uv', new THREE.BufferAttribute(newUv, 2));
    if (newCol) nGeo.setAttribute('color', new THREE.BufferAttribute(newCol, 3));
    nGeo.setIndex(new THREE.BufferAttribute(newIndex, 1));
    nGeo.computeVertexNormals();
    const old = entry.mesh.geometry;
    entry.mesh.geometry = nGeo;
    entry.originalUV = nGeo.attributes.uv ? nGeo.attributes.uv.clone() : null;
    try { old.dispose(); } catch (e) {}
    try { entry.mesh.material.needsUpdate = true; } catch (e) {}
    return { flipped: flipped ? 1 : 0, holes: holeCount, tris: outIndex.length / 3 };
  }

  function autoFix() {
    bind();
    if (!C.hasModel()) { C.toast('Сначала создайте или загрузите 3D-модель', 'warning'); return; }
    let flipped = 0, holes = 0, filled = 0;
    C.allEntries().forEach((entry) => {
      if (!entry.mesh || entry.mesh.visible === false) return;
      const r = fixEntryGeometry(entry);
      if (!r) return;
      flipped += r.flipped; holes += r.holes; filled += r.tris;
    });
    if (!flipped && !holes) {
      C.toast('Замкнутость и нормали уже в порядке — исправлять нечего', 'info');
      return runCheck({ silent: true });
    }
    // Обновляем статистику треугольников
    let total = 0;
    C.allEntries().forEach((e) => {
      const g = e.mesh && e.mesh.geometry;
      if (g) total += Math.floor((g.index ? g.index.count : g.attributes.position.count) / 3);
    });
    const statTri = $('stat-tris');
    if (statTri) statTri.textContent = total.toLocaleString('ru-RU');
    const rep = runCheck({ silent: true });
    const parts = [];
    if (flipped) parts.push(`нормали развёрнуто: ${flipped}`);
    if (holes) parts.push(`закрыто дыр: ${holes} (+${fmt(filled)} тр.)`);
    C.toast(`Авто-исправление: ${parts.join(' · ')}`, 'success');
    return rep;
  }

  // ----------------------------------------------- РАЗДЕЛЕНИЕ И РАСКЛАДКА
  function scaleTris(tris, s) {
    const out = new Float32Array(tris.length);
    for (let i = 0; i < tris.length; i++) out[i] = tris[i] * s;
    return out;
  }

  function sliceTris(tris, axis, k) {
    const b = C.boundsOfTris(tris);
    const min = axis === 0 ? b.min.x : (axis === 1 ? b.min.y : b.min.z);
    const size = axis === 0 ? b.size.x : (axis === 1 ? b.size.y : b.size.z);
    const buckets = [];
    for (let i = 0; i < k; i++) buckets.push([]);
    for (let t = 0; t < tris.length; t += 9) {
      const c = (tris[t + axis] + tris[t + 3 + axis] + tris[t + 6 + axis]) / 3;
      const idx = clamp(Math.floor(((c - min) / (size || 1)) * k), 0, k - 1);
      buckets[idx].push(tris[t], tris[t + 1], tris[t + 2], tris[t + 3], tris[t + 4], tris[t + 5], tris[t + 6], tris[t + 7], tris[t + 8]);
    }
    return buckets.filter((arr) => arr.length >= 9).map((arr) => {
      const out = new Float32Array(arr.length);
      for (let i = 0; i < arr.length; i++) out[i] = arr[i];
      return out;
    });
  }

  function ensureFits(piece, settings, depth) {
    const b = C.boundsOfTris(piece.tris);
    const limits = [settings.bedX - 6, settings.bedY - 6, settings.bedZ - 4];
    const sizes = [b.size.x, b.size.y, b.size.z];
    let worst = null;
    for (let ax = 0; ax < 3; ax++) {
      if (sizes[ax] > limits[ax]) {
        const k = Math.ceil(sizes[ax] / limits[ax]);
        if (!worst || k > worst.k) worst = { ax, k };
      }
    }
    if (!worst || depth > 4) return [piece];
    const slabs = sliceTris(piece.tris, worst.ax, worst.k);
    const out = [];
    slabs.forEach((slab, i) => {
      const sub = ensureFits({ name: `${piece.name}_${i + 1}`, tris: slab }, settings, depth + 1);
      sub.forEach((p) => out.push(p));
    });
    return out;
  }

  function autoSplit(opts) {
    bind();
    if (!C.hasModel()) { C.toast('Сначала создайте или загрузите 3D-модель', 'warning'); return null; }
    const settings = getSettings();
    const rep = analyzeModel(settings);
    if (!rep) return null;
    const gap = 5;
    const maxSide = Math.max(settings.bedX, settings.bedY, settings.bedZ);
    const bigLimit = maxSide * 2.2;
    if (rep.dims.x > bigLimit || rep.dims.y > bigLimit || rep.dims.z > bigLimit * 1.5) {
      C.toast('Модель слишком велика для автоматического деления — уменьшите размер', 'warning');
      return null;
    }

    // Нарезаем по деталям, затем каждую деталь — по необходимости
    const pieces = [];
    C.entries().forEach((entry) => {
      const wt = C.worldTriangles(entry);
      if (!wt.length) return;
      // миллиметры + Z-вверх (как в слайсере): (x, y, z) -> (x, -z, y)
      let tris = window.MeshyPrint.toZUp(scaleTris(wt, rep.scale));
      const name = (entry.part.name || ('Деталь ' + (entry.index + 1))).replace(/\s+/g, '_');
      const parts = ensureFits({ name, tris }, settings, 0);
      parts.forEach((p) => pieces.push(p));
    });
    if (!pieces.length) { C.toast('Нет видимых деталей для раскладки', 'warning'); return null; }
    if (pieces.length > 60) {
      C.toast(`Слишком много фрагментов (${pieces.length}) — уменьшите размер модели`, 'warning');
      return null;
    }

    const items = pieces.map((p) => {
      const b = C.boundsOfTris(p.tris);
      return { name: p.name, tris: p.tris, b, w: b.size.x, d: b.size.y, h: b.size.z };
    });
    items.sort((a, b) => Math.max(b.w, b.d) - Math.max(a.w, a.d));

    const plates = [];
    const newPlate = () => ({ x: 0, y: 0, rowStartY: 0, rowH: 0, items: [] });
    items.forEach((it) => {
      let placed = false;
      for (const plate of plates) {
        let px = null, py = null, newRow = false;
        if (plate.x + it.w <= settings.bedX + 0.01 && plate.y + it.d <= settings.bedY + 0.01) {
          px = plate.x; py = plate.y;
        } else {
          const ny = plate.rowStartY + plate.rowH + gap;
          if (plate.rowH > 0 && it.w <= settings.bedX + 0.01 && ny + it.d <= settings.bedY + 0.01) {
            px = 0; py = ny; newRow = true;
          }
        }
        if (px === null) continue;
        if (newRow) { plate.rowStartY = py; plate.rowH = it.d; plate.y = py; }
        else plate.rowH = Math.max(plate.rowH, it.d);
        plate.x = px + it.w + gap;
        plate.items.push({
          name: it.name, tris: it.tris, px, py, w: it.w, d: it.d, h: it.h,
          tx: px - it.b.min.x, ty: py - it.b.min.y, tz: -it.b.min.z
        });
        placed = true;
        break;
      }
      if (!placed) {
        const plate = newPlate();
        plate.rowH = it.d;
        plate.x = it.w + gap;
        plate.items.push({
          name: it.name, tris: it.tris, px: 0, py: 0, w: it.w, d: it.d, h: it.h,
          tx: -it.b.min.x, ty: -it.b.min.y, tz: -it.b.min.z
        });
        plates.push(plate);
      }
    });

    lastSplit = { plates, settings, pieces: items.length, modelName: C.modelName() };
    renderSplit(lastSplit, rep);
    if (!opts || !opts.silent) {
      if (items.length === 1 && plates.length === 1) {
        C.toast('Модель целиком помещается на одной пластине — деление не требуется', 'success');
      } else {
        C.toast(`Раскладка готова: ${items.length} частей на ${plates.length} пласт.`, 'success');
      }
    }
    return lastSplit;
  }

  function renderSplit(split, rep) {
    const box = $('print-split-box'), out = $('print-split-result'), pill = $('print-split-pill');
    if (!box || !out) return;
    box.classList.remove('hidden');
    const settings = split.settings;
    if (pill) {
      pill.textContent = `${split.plates.length} пласт. · ${split.pieces} част.`;
      pill.className = 'pill green';
    }
    out.innerHTML = split.plates.map((plate, pi) => {
      const rows = plate.items.map((it) => {
        const fits = it.px + it.w <= settings.bedX + 0.01 && it.py + it.d <= settings.bedY + 0.01 && it.h <= settings.bedZ + 0.01;
        return `<div class="m-plate-item"><span>${C.esc(it.name)} — ${fmt(it.w)}×${fmt(it.d)}×${fmt(it.h)} мм</span><span class="m-tag ${fits ? 'ok' : 'bad'}">${fits ? 'в стол' : 'не влезает'}</span></div>`;
      }).join('');
      const usedArea = plate.items.reduce((s, it) => s + it.w * it.d, 0);
      const pct = Math.round(100 * usedArea / Math.max(1, settings.bedX * settings.bedY));
      return `<div class="m-plate"><div class="m-plate-head"><span>Пластина ${pi + 1} · ${plate.items.length} шт. · ${pct}% стола</span><span class="m-tag ok">${settings.bedX}×${settings.bedY}×${settings.bedZ} мм</span></div>${rows}</div>`;
    }).join('');
  }

  function fitToBed() {
    bind();
    if (!C.hasModel()) { C.toast('Сначала создайте или загрузите 3D-модель', 'warning'); return; }
    const settings = getSettings();
    const rep = analyzeModel(settings);
    if (!rep) return;
    const dims = [rep.bounds.size.x, rep.bounds.size.y, rep.bounds.size.z].sort((a, b) => b - a);
    const bed = [settings.bedX, settings.bedY, settings.bedZ].sort((a, b) => b - a);
    let maxScale = Infinity;
    for (let i = 0; i < 3; i++) {
      if (dims[i] > 0 && bed[i] > 0) maxScale = Math.min(maxScale, bed[i] / dims[i]);
    }
    if (!Number.isFinite(maxScale)) return;
    const slider = $('print-size-slider');
    const maxVal = slider ? parseFloat(slider.max) || 400 : 400;
    const minVal = slider ? parseFloat(slider.min) || 20 : 20;
    let mm = Math.floor(maxScale * rep.maxDim);
    mm = clamp(mm, minVal, maxVal);
    if (slider) slider.value = String(mm);
    const label = $('val-print-size');
    if (label) label.textContent = `${Math.round(mm)} мм`;
    const res = runCheck({ silent: true });
    const ok = res && res.fit && res.fit.ok;
    C.toast(ok ? `Модель вписана в стол: ${Math.round(mm)} мм по длинной стороне` : 'Не удалось вписать — проверьте размеры стола', ok ? 'success' : 'warning');
  }

  function bind() {
    if (bound) return;
    bound = true;
    const slider = $('print-size-slider'), label = $('val-print-size');
    if (slider) {
      const sync = () => { if (label) label.textContent = `${Math.round(parseFloat(slider.value) || 100)} мм`; };
      slider.addEventListener('input', sync);
      sync();
    }
  }

  function reset() {
    lastReport = null;
    lastSplit = null;
    const checks = $('print-checks'), metrics = $('print-metrics'), empty = $('print-report-empty');
    const pill = $('print-score-pill'), box = $('print-split-box');
    if (checks) checks.innerHTML = '';
    if (metrics) { metrics.innerHTML = ''; metrics.classList.add('hidden'); }
    if (empty) empty.classList.remove('hidden');
    if (pill) { pill.textContent = '—'; pill.className = 'pill'; pill.style.color = ''; pill.style.borderColor = ''; }
    if (box) box.classList.add('hidden');
  }

  window.MeshyPrint = {
    MATERIALS, getSettings, analyzeTris, analyzeModel, runCheck, autoFix, autoSplit, fitToBed, bind, reset, renderSplit,
    sliceTris, scaleTris,
    get lastReport() { return lastReport; },
    get lastSplit() { return lastSplit; }
  };
})();
