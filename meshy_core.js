/* =========================================================================
   MeshyCore — общие утилиты для офлайн-модулей Meshy (геометрия, ZIP, STL)
   ========================================================================= */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const ST = () => window.APP_STATE || {};
  const BR = () => window.MESHY_BRIDGE || {};
  const T3 = () => window.THREE;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n, d = 1) => Number(n || 0).toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: 0 });

  const store = {
    get(key, def) {
      try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : def; } catch (e) { return def; }
    },
    set(key, val) {
      try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
    }
  };

  function toast(msg, type) {
    if (typeof window.showToast === 'function') window.showToast(msg, type || 'info');
  }

  function download(blob, filename) {
    if (typeof window.downloadBlob === 'function') { window.downloadBlob(blob, filename); return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }

  function sanitize(name) {
    if (typeof window.sanitizeFilename === 'function') return window.sanitizeFilename(name);
    return (name || '3d_model').replace(/[^a-zA-Zа-яА-Я0-9_-]+/g, '_').slice(0, 42);
  }

  function entries() {
    return (BR().partEntries || []).filter((e) => e && e.mesh && e.mesh.geometry && e.mesh.visible !== false);
  }
  function allEntries() { return (BR().partEntries || []); }

  function updateWorld() {
    const g = BR().modelGroup;
    if (g) g.updateMatrixWorld(true);
  }

  function hasModel() {
    return Boolean(ST().currentBlueprint) && (BR().partEntries || []).length > 0;
  }

  function modelName() {
    const bp = ST().currentBlueprint;
    return (bp && bp.objectName) || '3D_модель';
  }

  // Мировые координаты всех треугольников одного меша: Float32Array (9 чисел на треугольник)
  function worldTriangles(entry) {
    const THREE = T3();
    const geo = entry.mesh.geometry;
    const pos = geo && geo.attributes && geo.attributes.position;
    if (!pos) return new Float32Array(0);
    const idx = geo.index;
    const count = idx ? idx.count : pos.count;
    const triCount = Math.floor(count / 3);
    const out = new Float32Array(triCount * 9);
    entry.mesh.updateWorldMatrix(true, false);
    const m = entry.mesh.matrixWorld;
    const v = new THREE.Vector3();
    let o = 0;
    for (let i = 0; i + 2 < count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const vi = idx ? idx.getX(i + k) : (i + k);
        v.fromBufferAttribute(pos, vi).applyMatrix4(m);
        out[o++] = v.x; out[o++] = v.y; out[o++] = v.z;
      }
    }
    return out;
  }

  function allWorldTriangles() {
    updateWorld();
    const list = entries();
    let total = 0;
    const parts = [];
    list.forEach((e) => {
      const t = worldTriangles(e);
      if (t.length) { parts.push(t); total += t.length; }
    });
    const out = new Float32Array(total);
    let off = 0;
    parts.forEach((t) => { out.set(t, off); off += t.length; });
    return out;
  }

  function boundsOfTris(tris) {
    if (!tris || tris.length < 3) {
      return { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 }, size: { x: 0, y: 0, z: 0 }, center: { x: 0, y: 0, z: 0 }, maxDim: 0, diag: 0 };
    }
    let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < tris.length; i += 3) {
      const x = tris[i], y = tris[i + 1], z = tris[i + 2];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const sx = maxX - minX, sy = maxY - minY, sz = maxZ - minZ;
    return {
      min: { x: minX, y: minY, z: minZ }, max: { x: maxX, y: maxY, z: maxZ },
      size: { x: sx, y: sy, z: sz },
      center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 },
      maxDim: Math.max(sx, sy, sz),
      diag: Math.sqrt(sx * sx + sy * sy + sz * sz)
    };
  }

  function mergeBounds(a, b) {
    if (!a) return b; if (!b) return a;
    return {
      min: { x: Math.min(a.min.x, b.min.x), y: Math.min(a.min.y, b.min.y), z: Math.min(a.min.z, b.min.z) },
      max: { x: Math.max(a.max.x, b.max.x), y: Math.max(a.max.y, b.max.y), z: Math.max(a.max.z, b.max.z) },
      size: { x: Math.max(a.max.x, b.max.x) - Math.min(a.min.x, b.min.x), y: Math.max(a.max.y, b.max.y) - Math.min(a.min.y, b.min.y), z: Math.max(a.max.z, b.max.z) - Math.min(a.min.z, b.min.z) },
      get maxDim() { return Math.max(this.size.x, this.size.y, this.size.z); }
    };
  }

  // ------------------------------ CRC32 + ZIP (без сжатия) ------------------------------
  let crcTable = null;
  function getCrcTable() {
    if (crcTable) return crcTable;
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      crcTable[n] = c >>> 0;
    }
    return crcTable;
  }
  function crc32(bytes) {
    const t = getCrcTable();
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = t[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  // files: [{ name: string, data: Uint8Array | string }]
  function makeZip(files) {
    const enc = new TextEncoder();
    const chunks = [], central = [];
    let offset = 0;
    const now = new Date();
    const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF;
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
    files.forEach((f) => {
      const name = enc.encode(f.name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      const size = data.length;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true);
      lh.setUint16(4, 20, true);
      lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true);
      lh.setUint16(10, dosTime, true);
      lh.setUint16(12, dosDate, true);
      lh.setUint32(14, crc, true);
      lh.setUint32(18, size, true);
      lh.setUint32(22, size, true);
      lh.setUint16(26, name.length, true);
      lh.setUint16(28, 0, true);
      chunks.push(new Uint8Array(lh.buffer), name, data);

      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true);
      ch.setUint16(4, 20, true);
      ch.setUint16(6, 20, true);
      ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true);
      ch.setUint16(12, dosTime, true);
      ch.setUint16(14, dosDate, true);
      ch.setUint32(16, crc, true);
      ch.setUint32(20, size, true);
      ch.setUint32(24, size, true);
      ch.setUint16(28, name.length, true);
      ch.setUint16(30, 0, true);
      ch.setUint16(32, 0, true);
      ch.setUint16(34, 0, true);
      ch.setUint16(36, 0, true);
      ch.setUint32(38, 0, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + size;
    });
    let cdSize = 0;
    central.forEach((c) => { cdSize += c.length; });
    const eocd = new DataView(new ArrayBuffer(22));
    eocd.setUint32(0, 0x06054b50, true);
    eocd.setUint16(8, files.length, true);
    eocd.setUint16(10, files.length, true);
    eocd.setUint32(12, cdSize, true);
    eocd.setUint32(16, offset, true);
    eocd.setUint16(20, 0, true);
    let total = 0;
    chunks.forEach((c) => { total += c.length; });
    central.forEach((c) => { total += c.length; });
    total += 22;
    const out = new Uint8Array(total);
    let o = 0;
    chunks.forEach((c) => { out.set(c, o); o += c.length; });
    central.forEach((c) => { out.set(c, o); o += c.length; });
    out.set(new Uint8Array(eocd.buffer), o);
    return out;
  }

  // Бинарный STL из Float32Array треугольников (9 чисел на треугольник)
  function binarySTL(tris, headerText) {
    const triCount = Math.floor(tris.length / 9);
    const buf = new ArrayBuffer(84 + triCount * 50);
    const view = new DataView(buf);
    const u8 = new Uint8Array(buf);
    const header = String(headerText || '3D Balovstvo Meshy export').slice(0, 79);
    for (let i = 0; i < header.length; i++) u8[i] = header.charCodeAt(i) & 0x7F;
    view.setUint32(80, triCount, true);
    let off = 84;
    for (let t = 0; t < triCount; t++) {
      const i = t * 9;
      const ax = tris[i], ay = tris[i + 1], az = tris[i + 2];
      const bx = tris[i + 3], by = tris[i + 4], bz = tris[i + 5];
      const cx = tris[i + 6], cy = tris[i + 7], cz = tris[i + 8];
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      view.setFloat32(off, nx, true); view.setFloat32(off + 4, ny, true); view.setFloat32(off + 8, nz, true);
      view.setFloat32(off + 12, ax, true); view.setFloat32(off + 16, ay, true); view.setFloat32(off + 20, az, true);
      view.setFloat32(off + 24, bx, true); view.setFloat32(off + 28, by, true); view.setFloat32(off + 32, bz, true);
      view.setFloat32(off + 36, cx, true); view.setFloat32(off + 40, cy, true); view.setFloat32(off + 44, cz, true);
      view.setUint16(off + 48, 0, true);
      off += 50;
    }
    return new Uint8Array(buf);
  }

  window.MeshyCore = {
    $, ST, BR, T3, sleep, clamp, esc, fmt, store, toast, download, sanitize,
    entries, allEntries, updateWorld, hasModel, modelName,
    worldTriangles, allWorldTriangles, boundsOfTris, mergeBounds,
    crc32, makeZip, binarySTL
  };
})();
