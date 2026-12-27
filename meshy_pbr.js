/* =========================================================================
   MeshyPBR — PBR-пресеты материалов, процедурные текстуры (albedo / normal /
   roughness) и упрощение сетки Low Poly. Работает полностью офлайн.
   ========================================================================= */
(function () {
  'use strict';

  const C = window.MeshyCore;
  const $ = C.$, ST = C.ST, T3 = C.T3, clamp = C.clamp;

  const PRESETS = {
    gold:    { label: 'Золото',   color: '#ffc93c', metalness: 1.0,  roughness: 0.16, tex: 'noise',   tint: '#e8b23a' },
    chrome:  { label: 'Хром',     color: '#f2f5f8', metalness: 1.0,  roughness: 0.06, tex: 'metal',   tint: '#d7dde3' },
    steel:   { label: 'Металл',   color: '#9aa5b1', metalness: 0.95, roughness: 0.3,  tex: 'metal',   tint: '#98a2ad' },
    wood:    { label: 'Дерево',   color: '#9a5b25', metalness: 0.0,  roughness: 0.62, tex: 'wood',    tint: '#9a5b25' },
    carbon:  { label: 'Карбон',   color: '#1b2027', metalness: 0.35, roughness: 0.32, tex: 'carbon',  tint: '#232930' },
    ceramic: { label: 'Керамика', color: '#f2f0ea', metalness: 0.0,  roughness: 0.12, tex: 'noise',   tint: '#ece9e1', clearcoat: 0.8, clearcoatRoughness: 0.15 },
    clay:    { label: 'Глина',    color: '#c2704a', metalness: 0.0,  roughness: 0.86, tex: 'noise',   tint: '#c2704a' },
    marble:  { label: 'Мрамор',   color: '#f4f2ee', metalness: 0.0,  roughness: 0.18, tex: 'marble',  tint: '#f1eee8', clearcoat: 0.5, clearcoatRoughness: 0.2 },
    glass:   { label: 'Стекло',   color: '#bfe9ff', metalness: 0.0,  roughness: 0.05, opacity: 0.42, tex: 'noise', tint: '#cdeeff' },
    neon:    { label: 'Неон',     color: '#c8f560', metalness: 0.1,  roughness: 0.25, emissive: '#c8f560', emissiveIntensity: 1.5, tex: 'noise', tint: '#c8f560' },
    fabric:  { label: 'Ткань',    color: '#7a4bd6', metalness: 0.0,  roughness: 0.9,  tex: 'fabric',  tint: '#7a4bd6' },
    stone:   { label: 'Камень',   color: '#7b7468', metalness: 0.0,  roughness: 0.84, tex: 'stone',   tint: '#7b7468' }
  };

  const TEX_LIST = ['wood', 'marble', 'carbon', 'metal', 'fabric', 'stone', 'noise'];
  const TEX_TO_PRESET = { wood: 'wood', marble: 'marble', carbon: 'carbon', metal: 'steel', fabric: 'fabric', stone: 'stone', noise: 'ceramic' };

  // UV-развёртка «box projection» для геометрий без uv (чтобы PBR-карты
  // корректно рендерились и проходили проверку glTF при экспорте .GLB)
  function ensureUV(entry) {
    try {
      const mesh = entry && entry.mesh;
      const geo = mesh && mesh.geometry;
      if (!geo || !geo.attributes || !geo.attributes.position || geo.attributes.uv) return;
      const THREE = T3();
      const pos = geo.attributes.position;
      let nor = geo.attributes.normal;
      if (!nor) { try { geo.computeVertexNormals(); } catch (e) {} nor = geo.attributes.normal; }
      if (!geo.boundingBox) geo.computeBoundingBox();
      const bb = geo.boundingBox;
      if (!bb) return;
      const sx = Math.max(bb.max.x - bb.min.x, 1e-5), sy = Math.max(bb.max.y - bb.min.y, 1e-5), sz = Math.max(bb.max.z - bb.min.z, 1e-5);
      const uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        const x = (pos.getX(i) - bb.min.x) / sx, y = (pos.getY(i) - bb.min.y) / sy, z = (pos.getZ(i) - bb.min.z) / sz;
        let nx = 0, ny = 0, nz = 1;
        if (nor) { nx = Math.abs(nor.getX(i)); ny = Math.abs(nor.getY(i)); nz = Math.abs(nor.getZ(i)); }
        let u, v;
        if (nx >= ny && nx >= nz) { u = z; v = y; }
        else if (ny >= nx && ny >= nz) { u = x; v = z; }
        else { u = x; v = y; }
        uv[i * 2] = u; uv[i * 2 + 1] = v;
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    } catch (e) {}
  }

  function ensureUVs() {
    C.entries().forEach((entry) => {
      const mat = entry.mesh && entry.mesh.material;
      if (mat && !Array.isArray(mat) && (mat.map || mat.normalMap || mat.roughnessMap)) ensureUV(entry);
    });
  }

  function selectedEntries(useSelection) {
    const all = C.entries();
    if (!all.length) return [];
    const sel = ST().selectedPartIndex;
    if (useSelection !== false && sel >= 0) {
      const hit = all.filter((e) => e.index === sel);
      if (hit.length) return hit;
    }
    return all;
  }

  function parseHex(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return [200, 200, 200];
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  // ------------------------------------------------------------------ PRESETS
  function applyCore(entry, key, opts) {
    const p = PRESETS[key];
    if (!p) return false;
    const THREE = T3();
    const mat = entry.mesh.material;
    if (!mat || Array.isArray(mat)) return false;
    const texType = (opts && opts.texType) || p.tex;
    const silent = Boolean(opts && opts.silent);

    // базовые PBR-параметры
    mat.color.set(p.color);
    mat.metalness = p.metalness;
    mat.roughness = p.roughness;
    mat.envMapIntensity = 1.25;
    mat.bumpMap = null;
    mat.bumpScale = 0;

    if (p.opacity != null) {
      mat.opacity = p.opacity;
      mat.transparent = true;
      mat.depthWrite = false;
    } else {
      const baseOp = clamp(Number(entry.part.opacity != null ? entry.part.opacity : 1), 0.12, 1);
      mat.opacity = baseOp;
      mat.transparent = baseOp < 0.99 || Boolean(entry.baseTransparent);
      mat.depthWrite = !mat.transparent;
    }

    if (p.emissive) {
      mat.emissive.set(p.emissive);
      mat.emissiveIntensity = p.emissiveIntensity;
    } else {
      const be = entry.baseEmissive || { hex: 0, intensity: 1 };
      mat.emissive.setHex(be.hex || 0);
      mat.emissiveIntensity = be.intensity || 1;
    }
    if ('clearcoat' in mat) {
      mat.clearcoat = p.clearcoat || 0;
      mat.clearcoatRoughness = p.clearcoatRoughness != null ? p.clearcoatRoughness : 0.2;
    }

    // карты: либо процедурная текстура, либо сброс
    if (opts && opts.noTexture) {
      mat.map = null; mat.normalMap = null; mat.roughnessMap = null;
      mat.normalScale = new THREE.Vector2(1, 1);
    } else if (opts && opts.texture) {
      ensureUV(entry);
      const bundle = getTextureBundle(texType, p.tint || p.color, opts.repeat || 2);
      mat.map = bundle.albedo;
      mat.normalMap = bundle.normal;
      mat.roughnessMap = bundle.rough;
      mat.normalScale = new THREE.Vector2(0.85, 0.85);
      mat.roughness = 1.0;
      mat.color.set('#ffffff');
    }

    mat.needsUpdate = true;
    entry.mesh.castShadow = mat.opacity >= 0.99;

    entry.part.color = p.color;
    entry.part.metalness = p.metalness;
    entry.part.roughness = p.roughness;
    entry.part.pbrPreset = key;
    if (opts && opts.noTexture) {
      delete entry.part.pbrTex;
    } else if (opts && opts.texture) {
      entry.part.pbrTex = texType;
    }
    if (p.opacity != null) entry.part.opacity = p.opacity;
    if (silent) return true;
    return true;
  }

  function applyPreset(key) {
    if (!PRESETS[key]) return;
    if (!C.hasModel()) { C.toast('Сначала создайте или загрузите 3D-модель', 'warning'); return; }
    const list = selectedEntries(true);
    list.forEach((entry) => applyCore(entry, key, { noTexture: true }));
    setActiveChip(key);
    refreshStatus();
    try { if (typeof window.renderPartsList === 'function') window.renderPartsList(); } catch (e) {}
    const scope = list.length < C.entries().length || ST().selectedPartIndex >= 0 ? ' (выбранная деталь)' : '';
    C.toast(`Материал «${PRESETS[key].label}» применён${scope}`, 'success');
  }

  function setActiveChip(key) {
    document.querySelectorAll('.m-pbr-chip').forEach((b) => b.classList.toggle('active', b.dataset.pbr === key));
  }

  function refreshStatus(extra) {
    const el = $('pbr-status');
    if (!el) return;
    const all = C.allEntries();
    if (!all.length) { el.textContent = 'Текущая модель: —'; return; }
    const presets = [...new Set(all.map((e) => e.part.pbrPreset).filter(Boolean))].map((k) => (PRESETS[k] ? PRESETS[k].label : k));
    const texs = [...new Set(all.map((e) => e.part.pbrTex).filter(Boolean))];
    let s = `Модель: «${C.modelName()}» · деталей: ${all.length}`;
    if (presets.length) s += ` · материал: ${presets.join(', ')}`;
    if (texs.length) s += ` · текстура: ${texs.join(', ')}`;
    if (extra) s += ` · ${extra}`;
    el.textContent = s;
  }

  // --------------------------------------------------------- ПРОЦЕДУРНЫЕ ТЕКСТУРЫ
  const S = 256;
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeNoise(seed, px, py) {
    const periodX = Math.max(1, Math.round(px)), periodY = Math.max(1, Math.round(py));
    const g = new Float32Array(periodX * periodY);
    const r = rng(seed);
    for (let i = 0; i < g.length; i++) g[i] = r();
    return function (x, y) {
      const xi = Math.floor(x), yi = Math.floor(y);
      let fx = x - xi, fy = y - yi;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const x0 = ((xi % periodX) + periodX) % periodX, y0 = ((yi % periodY) + periodY) % periodY;
      const x1 = (x0 + 1) % periodX, y1 = (y0 + 1) % periodY;
      const a = g[y0 * periodX + x0], b = g[y0 * periodX + x1], c = g[y1 * periodX + x0], d = g[y1 * periodX + x1];
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
  }

  // Возвращает { H: Float32Array (высота), A: Uint8ClampedArray (RGB), R: Float32Array (шероховатость) }
  function generateFields(type, tint) {
    const H = new Float32Array(S * S);
    const A = new Uint8ClampedArray(S * S * 3);
    const R = new Float32Array(S * S);
    const tintRGB = parseHex(tint || '#b8b8b8');
    let fns;
    if (type === 'wood') {
      const warp = makeNoise(11, 4, 4), grain = makeNoise(23, 48, 10), fine = makeNoise(37, 64, 64);
      fns = (u, v) => {
        const w = warp(u * 4, v * 4);
        const ring = 0.5 + 0.5 * Math.sin((u * 16 + w * 3.2 + Math.sin(v * Math.PI * 2) * 0.8) * Math.PI * 2);
        const g = grain(u * 48, v * 10), f = fine(u * 64, v * 64);
        const t = clamp(0.25 + ring * 0.45 + (g - 0.5) * 0.35, 0, 1);
        const dark = [72, 42, 20], light = [200, 148, 92];
        return {
          h: clamp(ring * 0.55 + g * 0.3 + f * 0.15, 0, 1),
          rgb: [dark[0] + (light[0] - dark[0]) * t, dark[1] + (light[1] - dark[1]) * t, dark[2] + (light[2] - dark[2]) * t],
          r: 0.52 + (1 - ring) * 0.2 + g * 0.12
        };
      };
    } else if (type === 'marble') {
      const w1 = makeNoise(51, 3, 3), w2 = makeNoise(67, 8, 8);
      fns = (u, v) => {
        const w = w1(u * 3, v * 3), w2v = w2(u * 8, v * 8);
        const s = Math.sin((u * 3 + v * 2 + w * 1.6) * Math.PI * 2);
        const vein = Math.pow(1 - Math.abs(s), 9);
        const cloud = (w2v - 0.5) * 26 + (w - 0.5) * 14;
        const k = clamp(0.78 + vein * 0.22, 0, 1);
        return {
          h: clamp(0.55 - vein * 0.35 + w2v * 0.15, 0, 1),
          rgb: [(244 + cloud) * k, (242 + cloud) * k, (238 + cloud) * k * 0.99 + (1 - k) * 20],
          r: 0.12 + vein * 0.14 + w2v * 0.06
        };
      };
    } else if (type === 'carbon') {
      const n = makeNoise(71, 40, 40);
      fns = (u, v) => {
        const cu = u * 20, cv = v * 20;
        const iu = Math.floor(cu), iv = Math.floor(cv);
        const fu = cu - iu, fv = cv - iv;
        const over = ((iu + iv) % 4) < 2;
        const h = over ? Math.sin(fv * Math.PI) * (0.65 + 0.35 * Math.sin(fu * Math.PI)) : Math.sin(fu * Math.PI) * (0.65 + 0.35 * Math.sin(fv * Math.PI));
        const sheen = Math.pow(h, 3) * 0.6;
        const base = 24 + h * 28 + sheen * 38 + (n(u * 40, v * 40) - 0.5) * 10;
        return { h: clamp(h, 0, 1), rgb: [base * 0.95, base * 1.02, base * 1.12], r: 0.34 - h * 0.1 };
      };
    } else if (type === 'metal') {
      const streak = makeNoise(83, 3, 120), fine = makeNoise(97, 48, 48), blot = makeNoise(101, 6, 6);
      fns = (u, v) => {
        const s = streak(u * 3, v * 120), f = fine(u * 48, v * 48), b = blot(u * 6, v * 6);
        const t = clamp(s * 0.55 + f * 0.22 + b * 0.23, 0, 1);
        const lo = [108, 116, 126], hi = [224, 231, 238];
        return {
          h: clamp(s * 0.5 + f * 0.35 + 0.1, 0, 1),
          rgb: [lo[0] + (hi[0] - lo[0]) * t, lo[1] + (hi[1] - lo[1]) * t, lo[2] + (hi[2] - lo[2]) * t],
          r: 0.2 + (1 - s) * 0.22
        };
      };
    } else if (type === 'fabric') {
      const fuzz = makeNoise(113, 64, 64);
      fns = (u, v) => {
        const cu = u * 44, cv = v * 44;
        const iu = Math.floor(cu), iv = Math.floor(cv);
        const fu = cu - iu, fv = cv - iv;
        const over = ((iu + iv) % 2) === 0;
        const thread = over ? Math.sin(fv * Math.PI) : Math.sin(fu * Math.PI);
        const f = fuzz(u * 64, v * 64);
        const shade = 0.62 + thread * 0.3 + (f - 0.5) * 0.18;
        return {
          h: clamp(thread * 0.75 + f * 0.25, 0, 1),
          rgb: [tintRGB[0] * shade, tintRGB[1] * shade, tintRGB[2] * shade],
          r: 0.8 + (1 - thread) * 0.14 + f * 0.05
        };
      };
    } else if (type === 'stone') {
      const a = makeNoise(127, 5, 5), b = makeNoise(131, 11, 11), c = makeNoise(137, 23, 23), d = makeNoise(139, 47, 47);
      fns = (u, v) => {
        const n1 = a(u * 5, v * 5), n2 = b(u * 11, v * 11), n3 = c(u * 23, v * 23), n4 = d(u * 47, v * 47);
        const blob = n1 * 0.5 + n2 * 0.3 + n3 * 0.2;
        const crack = Math.pow(1 - Math.abs(n2 * 2 - 1), 12) * 0.6 + Math.pow(1 - Math.abs(n1 * 2 - 1), 16) * 0.4;
        const shade = 0.62 + blob * 0.5 - crack * 0.45 + (n4 - 0.5) * 0.14;
        return {
          h: clamp(0.5 + (blob - 0.5) * 0.9 - crack * 0.5 + (n4 - 0.5) * 0.25, 0, 1),
          rgb: [tintRGB[0] * shade, tintRGB[1] * shade, tintRGB[2] * shade],
          r: 0.78 + (1 - blob) * 0.16 + crack * 0.06
        };
      };
    } else { // noise — универсальная детализация
      const a = makeNoise(149, 6, 6), b = makeNoise(151, 14, 14), c = makeNoise(157, 36, 36), d = makeNoise(163, 72, 72);
      fns = (u, v) => {
        const n = a(u * 6, v * 6) * 0.42 + b(u * 14, v * 14) * 0.28 + c(u * 36, v * 36) * 0.18 + d(u * 72, v * 72) * 0.12;
        const shade = 0.8 + n * 0.36;
        return {
          h: clamp(n, 0, 1),
          rgb: [tintRGB[0] * shade, tintRGB[1] * shade, tintRGB[2] * shade],
          r: 0.4 + (1 - n) * 0.28
        };
      };
    }
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        const out = fns(u, v);
        const i = y * S + x;
        H[i] = clamp(out.h, 0, 1);
        A[i * 3] = clamp(out.rgb[0], 0, 255);
        A[i * 3 + 1] = clamp(out.rgb[1], 0, 255);
        A[i * 3 + 2] = clamp(out.rgb[2], 0, 255);
        R[i] = clamp(out.r, 0.03, 1);
      }
    }
    return { H, A, R };
  }

  const texCache = new Map();
  function getTextureBundle(type, tint, repeat) {
    const key = `${type}|${tint}|${repeat}`;
    if (texCache.has(key)) return texCache.get(key);
    const THREE = T3();
    const f = generateFields(type, tint);
    // albedo
    const cA = document.createElement('canvas'); cA.width = cA.height = S;
    const ctxA = cA.getContext('2d'); const imgA = ctxA.createImageData(S, S);
    for (let i = 0; i < S * S; i++) {
      imgA.data[i * 4] = f.A[i * 3]; imgA.data[i * 4 + 1] = f.A[i * 3 + 1]; imgA.data[i * 4 + 2] = f.A[i * 3 + 2]; imgA.data[i * 4 + 3] = 255;
    }
    ctxA.putImageData(imgA, 0, 0);
    // roughness (grayscale)
    const cR = document.createElement('canvas'); cR.width = cR.height = S;
    const ctxR = cR.getContext('2d'); const imgR = ctxR.createImageData(S, S);
    for (let i = 0; i < S * S; i++) {
      const g = Math.round(f.R[i] * 255);
      imgR.data[i * 4] = g; imgR.data[i * 4 + 1] = g; imgR.data[i * 4 + 2] = g; imgR.data[i * 4 + 3] = 255;
    }
    ctxR.putImageData(imgR, 0, 0);
    // normal map (Sobel по карте высот, с заворачиванием краёв)
    const cN = document.createElement('canvas'); cN.width = cN.height = S;
    const ctxN = cN.getContext('2d'); const imgN = ctxN.createImageData(S, S);
    const strength = type === 'noise' ? 3.2 : (type === 'fabric' ? 4.2 : 5.5);
    const H = f.H;
    const at = (x, y) => H[((y + S) % S) * S + ((x + S) % S)];
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * 0.5;
        const dy = (at(x, y + 1) - at(x, y - 1)) * 0.5;
        let nx = -dx * strength * 12, ny = -dy * strength * 12, nz = 1;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len; ny /= len; nz /= len;
        const i = (y * S + x) * 4;
        imgN.data[i] = Math.round((nx * 0.5 + 0.5) * 255);
        imgN.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        imgN.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        imgN.data[i + 3] = 255;
      }
    }
    ctxN.putImageData(imgN, 0, 0);

    const wrap = (canvas, srgb) => {
      const t = new THREE.CanvasTexture(canvas);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (srgb) t.encoding = THREE.sRGBEncoding;
      t.anisotropy = 4;
      t.repeat.set(repeat, repeat);
      t.needsUpdate = true;
      return t;
    };
    const bundle = {
      albedo: wrap(cA, true),
      normal: wrap(cN, false),
      rough: wrap(cR, false),
      type, tint
    };
    texCache.set(key, bundle);
    return bundle;
  }

  // Генерация и применение PBR-текстуры. Без аргумента — следующая текстура по кругу.
  function generateProcedural(typeOverride) {
    if (!C.hasModel()) { C.toast('Сначала создайте или загрузите 3D-модель', 'warning'); return; }
    const list = selectedEntries(true);
    const cur = list[0].part.pbrTex;
    const curPreset = list[0].part.pbrPreset && PRESETS[list[0].part.pbrPreset] ? list[0].part.pbrPreset : null;
    let type = typeOverride;
    if (!type) {
      if (!cur && curPreset) {
        // первый клик после выбора материала — его «родная» текстура
        type = PRESETS[curPreset].tex || 'noise';
      } else {
        const idx = TEX_LIST.indexOf(cur);
        type = TEX_LIST[(idx + 1) % TEX_LIST.length];
      }
    }
    if (TEX_LIST.indexOf(type) === -1) type = 'noise';
    const presetKey = curPreset && PRESETS[curPreset].tex === type
      ? curPreset
      : (TEX_TO_PRESET[type] || 'ceramic');
    const repeat = type === 'carbon' || type === 'fabric' ? 2 : 2;
    list.forEach((entry) => applyCore(entry, presetKey, { texture: true, texType: type, repeat }));
    setActiveChip(presetKey);
    refreshStatus(`текстура ${type}: albedo + normal + roughness`);
    try { if (typeof window.renderPartsList === 'function') window.renderPartsList(); } catch (e) {}
    C.toast(`PBR-текстура «${type}» создана: albedo + normal + roughness (сохраняется в .GLB)`, 'success');
    return type;
  }

  // ------------------------------------------------------------------ LOW POLY
  function decimateGeometry(geo, keep) {
    const THREE = T3();
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv || null;
    const idx = geo.index;
    if (!pos) return null;
    const origTri = Math.floor((idx ? idx.count : pos.count) / 3);
    if (origTri < 12) return null;
    const vCount = pos.count;
    const coords = new Float32Array(vCount * 3);
    let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < vCount; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      coords[i * 3] = x; coords[i * 3 + 1] = y; coords[i * 3 + 2] = z;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const maxDim = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1e-4);
    const triAt = (t, k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k);

    function clusterOnce(cell) {
      const map = new Map();
      const clusters = []; // {sx,sy,sz,n, u,v, first}
      const vmap = new Int32Array(vCount);
      for (let i = 0; i < vCount; i++) {
        const x = coords[i * 3], y = coords[i * 3 + 1], z = coords[i * 3 + 2];
        const key = `${Math.round((x - minX) / cell)}_${Math.round((y - minY) / cell)}_${Math.round((z - minZ) / cell)}`;
        let id = map.get(key);
        if (id === undefined) {
          id = clusters.length; map.set(key, id);
          clusters.push({ sx: 0, sy: 0, sz: 0, n: 0, u: 0, v: 0, first: i });
        }
        const c = clusters[id];
        c.sx += x; c.sy += y; c.sz += z; c.n++;
        if (uv) { c.u += uv.getX(i); c.v += uv.getY(i); }
        vmap[i] = id;
      }
      const centers = clusters.map((c) => ({ x: c.sx / c.n, y: c.sy / c.n, z: c.sz / c.n, u: c.u / c.n, v: c.v / c.n }));
      const seen = new Set();
      const tris = [];
      for (let t = 0; t < origTri; t++) {
        const a = vmap[triAt(t, 0)], b = vmap[triAt(t, 1)], c = vmap[triAt(t, 2)];
        if (a === b || b === c || a === c) continue;
        const key = [a, b, c].sort((x, y) => x - y).join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        tris.push(a, b, c);
      }
      return { centers, tris };
    }

    // Подбираем размер ячейки, чтобы реально получить упрощение
    let cell = maxDim * (0.012 + (1 - keep) * 0.14);
    let res = clusterOnce(cell);
    for (let attempt = 0; attempt < 5 && res.tris.length / 3 > origTri * clamp(keep + 0.18, 0.2, 1); attempt++) {
      cell *= 1.35;
      res = clusterOnce(cell);
    }
    const outTris = Math.floor(res.tris.length / 3);
    if (outTris === 0 || outTris >= origTri) return null;

    const positions = new Float32Array(outTris * 9);
    const normals = new Float32Array(outTris * 9);
    const uvs = uv ? new Float32Array(outTris * 6) : null;
    let p = 0, q = 0;
    for (let t = 0; t < res.tris.length; t += 3) {
      const a = res.centers[res.tris[t]], b = res.centers[res.tris[t + 1]], c = res.centers[res.tris[t + 2]];
      const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
      const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz);
      if (len < maxDim * maxDim * 1e-9) continue;
      nx /= len; ny /= len; nz /= len;
      positions[p] = a.x; positions[p + 1] = a.y; positions[p + 2] = a.z;
      positions[p + 3] = b.x; positions[p + 4] = b.y; positions[p + 5] = b.z;
      positions[p + 6] = c.x; positions[p + 7] = c.y; positions[p + 8] = c.z;
      normals[p] = nx; normals[p + 1] = ny; normals[p + 2] = nz;
      normals[p + 3] = nx; normals[p + 4] = ny; normals[p + 5] = nz;
      normals[p + 6] = nx; normals[p + 7] = ny; normals[p + 8] = nz;
      if (uvs) {
        uvs[q] = a.u; uvs[q + 1] = a.v; uvs[q + 2] = b.u; uvs[q + 3] = b.v; uvs[q + 4] = c.u; uvs[q + 5] = c.v;
      }
      p += 9; q += 6;
    }
    const finalTris = p / 9;
    if (finalTris === 0) return null;
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(positions.slice(0, p), 3));
    out.setAttribute('normal', new THREE.BufferAttribute(normals.slice(0, p), 3));
    if (uvs) out.setAttribute('uv', new THREE.BufferAttribute(uvs.slice(0, q), 2));
    return { geometry: out, tris: finalTris, origTris: origTri };
  }

  function lowPoly() {
    if (!C.hasModel()) { C.toast('Сначала создайте или загрузите 3D-модель', 'warning'); return; }
    const lvlEl = $('lowpoly-level');
    const keep = lvlEl ? clamp(parseFloat(lvlEl.value) || 0.45, 0.05, 0.95) : 0.45;
    const list = selectedEntries(true);
    let before = 0, after = 0, changed = 0;
    list.forEach((entry) => {
      const geo = entry.mesh.geometry;
      if (!geo || !geo.attributes.position) return;
      const orig = Math.floor((geo.index ? geo.index.count : geo.attributes.position.count) / 3);
      const res = decimateGeometry(geo, keep);
      if (!res) { before += orig; after += orig; return; }
      const old = entry.mesh.geometry;
      entry.mesh.geometry = res.geometry;
      entry.originalUV = res.geometry.attributes.uv ? res.geometry.attributes.uv.clone() : null;
      try { old.dispose(); } catch (e) {}
      const mat = entry.mesh.material;
      if (mat && !Array.isArray(mat)) { mat.flatShading = true; mat.needsUpdate = true; }
      entry.mesh.userData.lowPoly = true;
      before += res.origTris; after += res.tris; changed++;
    });
    if (!changed) {
      C.toast('Эту модель уже нельзя заметно упростить — она и так лёгкая', 'info');
      return;
    }
    // Пересчёт статистики треугольников
    let total = 0;
    C.allEntries().forEach((e) => {
      const g = e.mesh.geometry;
      if (g) total += Math.floor((g.index ? g.index.count : g.attributes.position.count) / 3);
    });
    const statTri = $('stat-tris');
    if (statTri) statTri.textContent = total.toLocaleString('ru-RU');
    refreshStatus(`Low Poly: ${C.fmt(after)} тр. (было ${C.fmt(before)})`);
    C.toast(`Low Poly готов: ${C.fmt(before)} → ${C.fmt(after)} треугольников (плоские грани)`, 'success');
  }

  // Переприменение сохранённых в blueprint настроек после пересборки модели
  function reapply() {
    let activeKey = null;
    C.allEntries().forEach((entry) => {
      const part = entry.part || {};
      if (!part.pbrPreset || !PRESETS[part.pbrPreset]) return;
      if (!activeKey) activeKey = part.pbrPreset;
      applyCore(entry, part.pbrPreset, part.pbrTex ? { texture: true, texType: part.pbrTex, repeat: 2, silent: true } : { noTexture: true, silent: true });
    });
    if (activeKey) setActiveChip(activeKey);
    else document.querySelectorAll('.m-pbr-chip').forEach((b) => b.classList.remove('active'));
    refreshStatus();
  }

  window.MeshyPBR = {
    PRESETS, applyPreset, generateProcedural, lowPoly, reapply, refreshStatus,
    ensureUV, ensureUVs, getTextureBundle, generateFields
  };
})();
