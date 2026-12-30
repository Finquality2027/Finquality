/* Texto de un PDF como renglones con posición (corre igual en el navegador y en Node para las pruebas).
   Devuelve [{p: página, y, it: [{x, w, s}], t: texto del renglón}] de arriba hacia abajo. */
(function (root) {
  async function renglones(pdfjsLib, data, opts) {
    const doc = await pdfjsLib.getDocument({ data: data, password: (opts && opts.password) || undefined, disableFontFace: true, useSystemFonts: false, isEvalSupported: false, stopAtErrors: false }).promise;
    const out = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p), tc = await page.getTextContent();
      const its = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ x: i.transform[4], y: i.transform[5], w: i.width, s: i.str.replace(/\s+/g, ' ').trim() }));
      its.sort((a, b) => b.y - a.y || a.x - b.x);
      let cur = null;
      for (const i of its) {
        if (!cur || Math.abs(cur.y - i.y) > 3.2) { cur = { p: p, y: i.y, it: [] }; out.push(cur); }
        cur.it.push({ x: Math.round(i.x * 10) / 10, w: Math.round(i.w * 10) / 10, s: i.s });
      }
    }
    out.forEach(r => { r.it.sort((a, b) => a.x - b.x); r.t = r.it.map(i => i.s).join(' '); });
    await doc.destroy();
    return out;
  }
  root.fqTexto = { renglones: renglones };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.fqTexto;
})(typeof self !== 'undefined' ? self : globalThis);
