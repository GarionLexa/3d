/* =========================================================================
   MeshyExport — экспорт для слайсеров: STL / OBJ / 3MF (миллиметры, Z-вверх)
   и ZIP с STL по частям после авто-разделения. Расширяет window.MeshyPrint.
   ========================================================================= */
(function () {
  'use strict';

  const C = window.MeshyCore;
  const MP = window.MeshyPrint;
  const fmt = C.fmt;

  // Перевод координат модели (Y-вверх) в Z-вверх для слайсеров: (x, y, z) -> (x, -z, y)
  function toZUp(tris) {
    const out = new Float32Array(tris.length);
    for (let i = 0; i < tris.length; i += 3) {
      out[i] = tris[i];
      out[i + 1] = -tris[i + 2];
      out[i + 2] = tris[i + 1];
    }
    return out;
  }

  function getModelMM() {
    const settings = MP.getSettings();
    const rep = MP.analyzeModel(settings);
    if (!rep) { C.toast('Сначала создайте или загрузите 3D-модель', 'warning'); return null; }
    const tris = toZUp(MP.scaleTris(rep.worldTris, rep.scale));
    const b = C.boundsOfTris(tris);
    const dx = -(b.min.x + b.max.x) / 2, dy = -(b.min.y + b.max.y) / 2, dz = -b.min.z;
    for (let i = 0; i < tris.length; i += 3) { tris[i] += dx; tris[i + 1] += dy; tris[i + 2] += dz; }
    return { tris, settings, rep, name: C.modelName() };
  }

  function exportSTL() {
    if (typeof MP.getSettings !== 'function') return;
    const m = getModelMM();
    if (!m) return;
    const bytes = C.binarySTL(m.tris, `3D Balovstvo ${m.name} ${Math.round(m.settings.targetMM)}mm`);
    C.download(new Blob([bytes], { type: 'model/stl' }), `${C.sanitize(m.name)}_${Math.round(m.settings.targetMM)}mm.stl`);
    C.toast(`Файл .STL сохранён (${Math.round(m.settings.targetMM)} мм, миллиметры)`, 'success');
  }

  function exportOBJ() {
    const m = getModelMM();
    if (!m) return;
    const tris = m.tris;
    const vMap = new Map();
    const verts = [];
    const faces = [];
    for (let t = 0; t < tris.length; t += 9) {
      const ids = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const x = tris[t + k * 3], y = tris[t + k * 3 + 1], z = tris[t + k * 3 + 2];
        const key = Math.round(x * 1000) + ',' + Math.round(y * 1000) + ',' + Math.round(z * 1000);
        let id = vMap.get(key);
        if (id === undefined) {
          id = verts.length / 3 + 1;
          vMap.set(key, id);
          verts.push(x, y, z);
        }
        ids[k] = id;
      }
      if (ids[0] !== ids[1] && ids[1] !== ids[2] && ids[0] !== ids[2]) faces.push(ids);
    }
    const lines = [`# 3D Balovstvo (офлайн) — ${m.name}`, `# units: millimeters, Z-up`, `o ${C.sanitize(m.name)}`];
    for (let i = 0; i < verts.length; i += 3) lines.push(`v ${verts[i].toFixed(4)} ${verts[i + 1].toFixed(4)} ${verts[i + 2].toFixed(4)}`);
    for (const f of faces) lines.push(`f ${f[0]} ${f[1]} ${f[2]}`);
    C.download(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }), `${C.sanitize(m.name)}_${Math.round(m.settings.targetMM)}mm.obj`);
    C.toast('Файл .OBJ сохранён (миллиметры, Z-вверх)', 'success');
  }

  function xmlEsc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  }

  function buildModelXml(name, tris) {
    const vMap = new Map();
    const verts = [];
    const trisOut = [];
    for (let t = 0; t < tris.length; t += 9) {
      const ids = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const x = tris[t + k * 3], y = tris[t + k * 3 + 1], z = tris[t + k * 3 + 2];
        const key = Math.round(x * 1000) + ',' + Math.round(y * 1000) + ',' + Math.round(z * 1000);
        let id = vMap.get(key);
        if (id === undefined) {
          id = verts.length / 3;
          vMap.set(key, id);
          verts.push(x, y, z);
        }
        ids[k] = id;
      }
      if (ids[0] !== ids[1] && ids[1] !== ids[2] && ids[0] !== ids[2]) trisOut.push(ids);
    }
    const vXml = [];
    for (let i = 0; i < verts.length; i += 3) {
      vXml.push(`<vertex x="${verts[i].toFixed(3)}" y="${verts[i + 1].toFixed(3)}" z="${verts[i + 2].toFixed(3)}"/>`);
    }
    const tXml = trisOut.map((f) => `<triangle v1="${f[0]}" v2="${f[1]}" v3="${f[2]}"/>`);
    return `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n` +
      ` <metadata name="Title">${xmlEsc(name)}</metadata>\n` +
      ` <metadata name="Application">3D Balovstvo (offline)</metadata>\n` +
      ` <resources>\n  <object id="1" type="model" name="${xmlEsc(name)}">\n   <mesh>\n    <vertices>\n     ${vXml.join('\n     ')}\n    </vertices>\n    <triangles>\n     ${tXml.join('\n     ')}\n    </triangles>\n   </mesh>\n  </object>\n </resources>\n` +
      ` <build><item objectid="1"/></build>\n</model>`;
  }

  function export3MF() {
    const m = getModelMM();
    if (!m) return;
    const contentTypes = `<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n</Types>`;
    const rels = `<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n</Relationships>`;
    const model = buildModelXml(m.name, m.tris);
    const zip = C.makeZip([
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rels },
      { name: '3D/3dmodel.model', data: model }
    ]);
    C.download(new Blob([zip], { type: 'model/3mf' }), `${C.sanitize(m.name)}_${Math.round(m.settings.targetMM)}mm.3mf`);
    C.toast(`Файл .3MF сохранён (${Math.round(m.settings.targetMM)} мм, единый объект)`, 'success');
  }

  function exportSplitSTLs() {
    if (!MP.lastSplit) MP.autoSplit({ silent: true });
    const split = MP.lastSplit;
    if (!split) { C.toast('Сначала выполните разделение модели', 'warning'); return; }
    const files = [];
    const readme = [];
    readme.push(`Модель: ${split.modelName}`);
    const s = split.settings;
    readme.push(`Стол: ${s.bedX} × ${s.bedY} × ${s.bedZ} мм · материал: ${s.material.toUpperCase()} · заполнение: ${s.infill}%`);
    readme.push(`Частей: ${split.pieces} · пластин: ${split.plates.length}`);
    readme.push('Все STL — в миллиметрах, Z-вверх, начало координат пластины в (0,0).');
    split.plates.forEach((plate, pi) => {
      readme.push('');
      readme.push(`--- Пластина ${pi + 1} (${plate.items.length} шт.) ---`);
      plate.items.forEach((it, ii) => {
        const tris = new Float32Array(it.tris.length);
        const ox = it.tx + it.px, oy = it.ty + it.py, oz = it.tz;
        for (let i = 0; i < it.tris.length; i += 3) {
          tris[i] = it.tris[i] + ox; tris[i + 1] = it.tris[i + 1] + oy; tris[i + 2] = it.tris[i + 2] + oz;
        }
        const fname = `plate${pi + 1}_${String(ii + 1).padStart(2, '0')}_${C.sanitize(it.name)}.stl`;
        files.push({ name: fname, data: C.binarySTL(tris, `${split.modelName} ${fname}`) });
        readme.push(`${fname} — ${fmt(it.w)}×${fmt(it.d)}×${fmt(it.h)} мм, позиция (${fmt(it.px)}, ${fmt(it.py)})`);
      });
    });
    files.push({ name: 'README.txt', data: '\uFEFF' + readme.join('\r\n') });
    const zip = C.makeZip(files);
    C.download(new Blob([zip], { type: 'application/zip' }), `${C.sanitize(split.modelName)}_split_${split.pieces}parts.zip`);
    C.toast(`ZIP сохранён: ${split.pieces} частей на ${split.plates.length} пластинах`, 'success');
  }

  Object.assign(MP, { exportSTL, exportOBJ, export3MF, exportSplitSTLs, toZUp, buildModelXml });
})();
