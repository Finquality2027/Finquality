/* Lectores de resúmenes y movimientos. Reciben los renglones de texto.js y devuelven:
   { formato, nombre, banco, tipo: 'tarjeta'|'cuenta', cierre: 'YYYY-MM-DD'|null, moneda: 'ARS'|'USD'|null,
     movs: [{ f: 'YYYY-MM-DD', d: descripción, m: monto (>0 gasto, <0 ingreso o devolución), u: 'ARS'|'USD',
              k: 'consumo'|'cargo'|'pago'|'ingreso'|'debito', q: [n, de]|null, p: persona|null }],
     control: [{ que, esperado, leido, ok }], avisos: [texto] }
   No hacen ningún pedido de red: todo se calcula en el dispositivo. */
(function (root) {
  var MES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, set: 9, sep: 9, oct: 10, nov: 11, dic: 12 };
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function numAR(s) { var m = /-?[\d.]*\d,\d{2}-?/.exec(String(s)); if (!m) return null; var t = m[0], neg = /^-|-$/.test(t); var v = parseFloat(t.replace(/-/g, '').replace(/\./g, '').replace(',', '.')); return isNaN(v) ? null : (neg ? -v : v); }
  function numUS(s) { var m = /^-?[\d,]*\d\.\d{2}$/.exec(String(s).trim()); if (!m) return null; var v = parseFloat(m[0].replace(/,/g, '')); return isNaN(v) ? null : v; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function texto(R) { return R.map(function (r) { return r.t; }).join('\n'); }
  function nombreLindo(s) { return String(s || '').toLowerCase().replace(/(^|[\s,])([a-záéíóúñ])/g, function (m, a, b) { return a + b.toUpperCase(); }).replace(/\s+/g, ' ').trim(); }

  /* ---------- Santander: resumen de tarjeta (Visa, Mastercard, American Express) ---------- */
  function esSantanderTarjeta(R) { var t = texto(R.slice(0, 60)); return /Resumen (Visa|Mastercard|American Express|Amex)/i.test(t) && /Copia fiel de car[aá]cter informativo/i.test(texto(R)) && /Per[ií]odo de consumos|Tarjetas incluidas en el resumen/i.test(texto(R)); }
  function santanderTarjeta(R) {
    var out = { formato: 'santander-tarjeta', nombre: 'Santander: resumen de tarjeta', banco: 'Santander', tipo: 'tarjeta', cierre: null, moneda: null, movs: [], control: [], avisos: [] };
    var marca = (/Resumen (Visa|Mastercard|American Express|Amex)/i.exec(texto(R.slice(0, 20))) || [])[1]; if (marca) out.nombre = 'Santander: resumen ' + marca;
    for (var i = 0; i < R.length; i++) {                       // cierre actual: tercera fecha del renglón de período
      var fs = R[i].t.match(/\b\d{2}\/\d{2}\/\d{2}\b/g);
      if (R[i].p === 1 && fs && fs.length >= 4) { var a = fs[2].split('/'); out.cierre = '20' + a[2] + '-' + a[1] + '-' + a[0]; break; }
    }
    var sec = null, persona = null, fecha = null, sub = {}, tot = {};
    R.forEach(function (r) {
      var t = r.t, m;
      if (/^Pago anterior y devoluciones/i.test(t)) { sec = 'pago'; persona = null; fecha = null; return; }
      if ((m = /^Movimientos de (.+)$/i.exec(t))) { sec = 'consumo'; persona = nombreLindo(m[1]); fecha = null; return; }
      if (/^Impuestos, intereses y percepciones/i.test(t)) { sec = 'cargo'; persona = null; fecha = null; return; }
      if (/^(Total a pagar|M[ií]nimo a pagar|Plan V|Cuotas a vencer|Legales|Informaci[oó]n)/i.test(t)) { if (!/^Total a pagar/i.test(t) || r.p > 1) sec = null; }
      if (!sec) return;
      var ars = null, usd = null, desc = null, cuota = null, f = null;
      r.it.forEach(function (it) {
        var s = it.s;
        if (/^-?\$ ?[\d.]+,\d{2}$/.test(s)) ars = Math.abs(numAR(s)) * (/^-/.test(s) ? -1 : 1);
        else if (/^-?U\$S ?[\d.]+,\d{2}$/.test(s)) usd = Math.abs(numAR(s)) * (/^-/.test(s) ? -1 : 1);
        else if (/^\d{2}\/\d{2}\/\d{2}$/.test(s) && it.x < 90) f = s;
        else if (/^\d+ de \d+$/.test(s)) cuota = s.split(' de ').map(Number);
        else if (it.x > 90 && it.x < 240 && desc === null) desc = s;
      });
      if (f) { var b = f.split('/'); fecha = '20' + b[2] + '-' + b[1] + '-' + b[0]; }
      if (desc && /^Subtotal de /i.test(desc)) { sub[nombreLindo(desc.replace(/^Subtotal de /i, ''))] = { ars: ars || 0, usd: usd || 0 }; return; }
      if (!desc || (ars === null && usd === null) || /^Saldo (anterior|del resumen)/i.test(desc) || /^(Fecha|Descripci)/i.test(desc)) return;
      desc = desc.replace(/\s+\$$/, '');
      var k = sec === 'pago' ? (/^su pago/i.test(desc) ? 'pago' : 'cargo') : sec;
      [['ARS', ars], ['USD', usd]].forEach(function (x) {
        if (x[1] === null) return;
        out.movs.push({ f: fecha || out.cierre, d: desc, m: r2(x[1]), u: x[0], k: k, q: cuota, p: persona });
        if (sec === 'consumo') { tot[persona] = tot[persona] || { ars: 0, usd: 0 }; tot[persona][x[0] === 'ARS' ? 'ars' : 'usd'] += x[1]; }
      });
    });
    Object.keys(sub).forEach(function (p) {
      var l = tot[p] || { ars: 0, usd: 0 };
      out.control.push({ que: 'Consumos de ' + p + ' en pesos', esperado: sub[p].ars, leido: r2(l.ars), ok: Math.abs(sub[p].ars - l.ars) < 0.015 });
      if (sub[p].usd || l.usd) out.control.push({ que: 'Consumos de ' + p + ' en dólares', esperado: sub[p].usd, leido: r2(l.usd), ok: Math.abs(sub[p].usd - l.usd) < 0.015 });
    });
    if (!out.cierre) out.avisos.push('No encontramos la fecha de cierre del resumen.');
    return out;
  }

  /* ---------- Banco Provincia: liquidación de tarjeta (Visa / Mastercard) ---------- */
  function esBaproTarjeta(R) { var t = texto(R.slice(0, 80)); return /Total Consumos de/i.test(texto(R)) && /CIERRE/.test(t) && /VENCIMIENTO/.test(t) && /Prox\.?\s*Cierre/i.test(t); }
  function fechaCorta(s) { var m = /(\d{1,2}) ([A-Za-zé]{3})[a-z.]* (\d{2})/.exec(s); if (!m) return null; var mm = MES[m[2].toLowerCase().slice(0, 3)]; return mm ? '20' + m[3] + '-' + p2(mm) + '-' + p2(+m[1]) : null; }
  function baproTarjeta(R) {
    var out = { formato: 'bapro-tarjeta', nombre: 'Banco Provincia: resumen de tarjeta', banco: 'Banco Provincia', tipo: 'tarjeta', cierre: null, moneda: null, movs: [], control: [], avisos: [] };
    var i, r;
    for (i = 0; i < R.length; i++) { var c = /CIERRE (\d{1,2} [A-Za-zé]{3}[a-z.]* \d{2})/.exec(R[i].t); if (c) { out.cierre = fechaCorta(c[1]); break; } }
    var yy = null, mm = null, persona = null, acum = { ars: 0, usd: 0 }, fin = false;
    R.forEach(function (r) {
      if (fin || r.p > 1 && /^(Plan V|CFTEA|Ud\.|Señor|Estimado)/i.test(r.t)) return;
      if (/^Plan V:/i.test(r.t)) { fin = true; return; }
      var a = r.it[0], m, dia = null;
      if (!a) return;
      if ((m = /^Tarjeta \d+ Total Consumos de (.+)$/i.exec(a.s))) {
        persona = nombreLindo(m[1]);
        var e = r.it.filter(function (x) { return x.x > 400; }).map(function (x) { return numAR(x.s); });
        out.movs.forEach(function (v) { if (v.k === 'consumo' && !v.p) v.p = persona; });
        out.control.push({ que: 'Consumos de ' + persona + ' en pesos', esperado: e[0] || 0, leido: r2(acum.ars), ok: Math.abs((e[0] || 0) - acum.ars) < 0.015 });
        if ((e[1] || 0) || acum.usd) out.control.push({ que: 'Consumos de ' + persona + ' en dólares', esperado: e[1] || 0, leido: r2(acum.usd), ok: Math.abs((e[1] || 0) - acum.usd) < 0.015 });
        acum = { ars: 0, usd: 0 }; return;
      }
      var comp = false;
      if ((m = /^(\d{2}) ([A-Za-zé]{3})[a-zé]*\.? (\d{2})(?: (\d{6}))?(?: [*A-Z])?$/.exec(a.s)) && MES[m[2].toLowerCase().slice(0, 3)] && a.x < 60) { yy = '20' + m[1]; mm = MES[m[2].toLowerCase().slice(0, 3)]; dia = +m[3]; comp = !!m[4]; }
      else if ((m = /^(\d{2})(?: (\d{6}))?(?: [*A-Z])?$/.exec(a.s)) && a.x > 60 && a.x < 110 && yy) { dia = +m[1]; comp = !!m[2]; }
      else return;
      var desc = r.it.filter(function (x) { return x.x > 110 && x.x < 400; }).map(function (x) { return x.s; }).join(' ').replace(/\s+\$$/, '').trim();
      var ars = null, usd = null;
      r.it.forEach(function (x) { if (x.x >= 400 && /^[\d.]+,\d{2}-?( \*)?$/.test(x.s)) { if (x.x < 500) ars = numAR(x.s); else usd = numAR(x.s); } });
      if (!desc || (ars === null && usd === null) || /^SALDO ANTERIOR/i.test(desc)) return;
      var pago = /^SU PAGO|^PAGO EN/i.test(desc), k = pago ? 'pago' : (comp ? 'consumo' : 'cargo'), q = null, cq = /C\.(\d{2})\/(\d{2})/.exec(desc);
      if (cq) q = [+cq[1], +cq[2]];
      var f = yy + '-' + p2(mm) + '-' + p2(dia);
      [['ARS', ars], ['USD', usd]].forEach(function (x) {
        if (x[1] === null) return;
        out.movs.push({ f: f, d: desc, m: r2(x[1]), u: x[0], k: k, q: q, p: k === 'consumo' ? null : persona });
        if (k === 'consumo') acum[x[0] === 'ARS' ? 'ars' : 'usd'] += x[1];
      });
    });
    if (!out.cierre) out.avisos.push('No encontramos la fecha de cierre del resumen.');
    return out;
  }

  /* ---------- Banco Provincia: consulta de movimientos de cuenta ---------- */
  function esBaproMov(R) { var t = texto(R.slice(0, 12)); return /Detalle de Movimientos/i.test(t) && /Cuenta: [\d-]+\/\d/.test(t) && /Importe/.test(t) && /Saldo/.test(t); }
  function baproMov(R) {
    var out = { formato: 'bapro-movimientos', nombre: 'Banco Provincia: movimientos de cuenta', banco: 'Banco Provincia', tipo: 'cuenta', cierre: null, moneda: null, movs: [], control: [], avisos: [] };
    var ult = null;
    R.forEach(function (r) {
      var a = r.it[0], m;
      if (!a) return;
      if ((m = /^(\d{1,2})-([a-zé]{3})[a-z]*-(\d{4})$/i.exec(a.s)) && MES[m[2].toLowerCase()]) {
        var nums = r.it.filter(function (x) { return x.x > 330 && numUS(x.s) !== null; }), desc = r.it.filter(function (x, j) { return j > 0 && x.x < 330; }).map(function (x) { return x.s; }).join(' ');
        if (!nums.length) { ult = null; return; }
        var imp = numUS(nums[0].s);
        ult = { f: m[3] + '-' + p2(MES[m[2].toLowerCase()]) + '-' + p2(+m[1]), d: desc, m: r2(-imp), u: null, k: imp >= 0 ? 'ingreso' : 'debito', q: null, p: null };
        out.movs.push(ult);
      } else if (ult && r.it.length === 1 && a.x > 100 && a.x < 330 && !/^(Esta informaci|y est[aá] supeditada|P[aá]gina)/i.test(a.s)) ult.d = (ult.d + ' ' + a.s).replace(/- (\d)/, '-$1');
      else ult = null;
    });
    out.avisos.push('Este listado no dice en qué moneda está la cuenta: elegila antes de pasar los movimientos a tu planilla.');
    return out;
  }

  /* ---------- Lectura general (formatos que todavía no conocemos) ---------- */
  function general(R) {
    var out = { formato: 'general', nombre: 'Formato no reconocido', banco: null, tipo: 'cuenta', cierre: null, moneda: null, movs: [], control: [], avisos: ['No reconocemos este formato. Leímos lo que pudimos: revisá fechas, importes y si cada renglón es un gasto o un ingreso.'] };
    R.forEach(function (r) {
      var m = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})\b/.exec(r.t); if (!m) return;
      var nums = r.it.map(function (x) { return { x: x.x, v: /^-?\$? ?[\d.]+,\d{2}-?$/.test(x.s) ? numAR(x.s) : null }; }).filter(function (x) { return x.v !== null; });
      if (!nums.length) return;
      var y = m[3].length === 2 ? '20' + m[3] : m[3], desc = r.it.filter(function (x, j) { return j > 0 && !/^-?\$? ?[\d.]+,\d{2}-?$/.test(x.s); }).map(function (x) { return x.s; }).join(' ').trim();
      if (!desc) desc = r.t.replace(m[0], '').replace(/-?\$? ?[\d.]+,\d{2}-?/g, '').trim();
      var imp = nums.length >= 2 ? nums[nums.length - 2].v : nums[0].v;      // si hay dos columnas, la última suele ser el saldo
      var pago = /su pago|pago en pesos|pago en d[oó]lares|pago en usd|pago de tarjeta|gracias por su pago/i.test(desc);
      out.movs.push({ f: y + '-' + p2(+m[2]) + '-' + p2(+m[1]), d: desc || 'Movimiento', m: r2(Math.abs(imp)), u: 'ARS', k: pago ? 'pago' : 'debito', q: null, p: null });
    });
    return out;
  }

  function leer(R) {
    try {
      if (esSantanderTarjeta(R)) return santanderTarjeta(R);
      if (esBaproTarjeta(R)) return baproTarjeta(R);
      if (esBaproMov(R)) return baproMov(R);
    } catch (e) { var g = general(R); g.avisos.unshift('Hubo un problema al leer este formato y usamos la lectura general.'); return g; }
    return general(R);
  }

  root.fqParsers = { leer: leer, numAR: numAR, numUS: numUS };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.fqParsers;
})(typeof self !== 'undefined' ? self : globalThis);
