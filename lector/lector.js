/* Pantalla para cargar resúmenes. Todo corre en el dispositivo: la política de la página (connect-src 'none')
   no deja hacer ningún pedido de red, así que el archivo no puede salir de acá. Al tablero se le pasan solo totales por mes y rubro. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var nf = function (v, d) { return Number(v).toLocaleString('es-AR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); };
  var ars = function (v) { return (v < 0 ? '−' : '') + '$ ' + nf(Math.abs(Math.round(v))); };
  var MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var fmes = function (k, sinAnio) { var a = k.split('-'); return MES[+a[1] - 1] + (sinAnio ? '' : ' ' + a[0]); };
  var dm = function (f) { return f ? f.slice(8, 10) + '/' + f.slice(5, 7) : ''; };
  var dma = function (f) { return f ? f.slice(8, 10) + '/' + f.slice(5, 7) + '/' + f.slice(0, 4) : ''; };
  var may = function (s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); };

  var DEF = {
    i: [['sue', 'Sueldos'], ['alq', 'Alquileres'], ['ren', 'Otras rentas']],
    c: [['viv', 'Vivienda (alquiler, expensas)'], ['com', 'Comida y supermercado'], ['egl', 'Electricidad, gas y agua'], ['tel', 'Internet y telefonía'], ['tra', 'Transporte y combustible'], ['ves', 'Vestimenta'], ['sal', 'Salud'], ['edu', 'Educación'], ['div', 'Diversión y esparcimiento'], ['imp', 'Impuestos y seguros']],
    d: [['mue', 'Muebles y hogar'], ['ser', 'Service del auto'], ['aut', 'Auto nuevo'], ['via', 'Viajes'], ['tec', 'Tecnología']]
  };
  var S = { emb: window.parent !== window, padre: null, rub: DEF, apr: {}, ya: {}, mep: 0, fx: 0, fxTxt: '', imput: 'fecha', L: [], man: {}, open: {}, fin: false };
  var R = fqRubros;
  /* Lo que el cliente corrige (comercio -> rubro) se recuerda solo en este dispositivo: al tablero no viaja ningún nombre de comercio. */
  var MEM = 'fq-lector-rubros';
  try { var g0 = JSON.parse(localStorage.getItem(MEM) || '{}'); if (g0 && typeof g0 === 'object') Object.keys(g0).slice(0, 800).forEach(function (k) { if (typeof g0[k] === 'string') S.apr[k] = g0[k]; }); } catch (e) { /* sin memoria en este navegador: se elige de nuevo */ }
  function recordar() { try { var o = apr(), ks = Object.keys(o); if (ks.length > 800) ks.slice(0, ks.length - 800).forEach(function (k) { delete o[k]; }); localStorage.setItem(MEM, JSON.stringify(o)); } catch (e) { /* idem */ } }

  /* ---------- con quién habla esta pantalla ---------- */
  function origenOk(o) {
    if (o === location.origin) return true;
    if (o === 'https://finquality2027.github.io' || o === 'https://app.finquality.com.ar') return true;
    if (/^https:\/\/n-[a-z0-9-]+-script\.googleusercontent\.com$/.test(o)) return true;     // tableros abiertos por el link
    return location.hostname === 'localhost' || location.hostname === '127.0.0.1';             // pruebas
  }
  function alPadre(m) { if (S.emb && S.padre) { m.fq = 'lector'; window.parent.postMessage(m, S.padre); return true; } return false; }
  function rubrosOk(r) {
    if (!r || typeof r !== 'object') return null;
    var o = {}, ok = true;
    ['i', 'c', 'd'].forEach(function (g) {
      if (!Array.isArray(r[g])) { ok = false; return; }
      o[g] = r[g].filter(function (c) { return Array.isArray(c) && /^[a-z0-9]{1,16}$/.test(String(c[0])); }).slice(0, 60).map(function (c) { return [String(c[0]), String(c[1] || c[0]).slice(0, 60)]; });
    });
    return ok ? o : null;
  }
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!S.emb || e.source !== window.parent || !d || d.fq !== 'lector' || d.t !== 'config' || !origenOk(e.origin)) return;
    S.padre = e.origin === 'null' ? '*' : e.origin;
    var r = rubrosOk(d.rubros); if (r) S.rub = r;
    S.ya = {}; if (d.fuentes && typeof d.fuentes === 'object') Object.keys(d.fuentes).slice(0, 400).forEach(function (k) { S.ya[k] = String(d.fuentes[k] || ''); });
    if (isFinite(d.mep) && d.mep > 0) { S.mep = +d.mep; if (!S.fxTxt) { S.fx = S.mep; S.fxTxt = nf(S.mep, 2); } }
    document.body.classList.toggle('dk', !!d.dk);
    $('#x').hidden = false;
    pintar();
  });

  /* ---------- lectura de archivos ---------- */
  function huella(lec) {
    var s = lec.formato + '|' + (lec.cierre || '') + '|' + lec.movs.map(function (v) { return v.f + ':' + v.m + ':' + v.u; }).join(','), h1 = 5381, h2 = 52711;
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 = ((h1 * 33) ^ c) | 0; h2 = ((h2 * 33) ^ c) | 0; }
    return lec.formato.replace(/[^a-z]/g, '').slice(0, 6) + (lec.cierre || (lec.movs[0] || {}).f || '').replace(/-/g, '') + ((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36)).slice(0, 10);
  }
  function leer(L, clave) {
    L.est = 'leyendo'; pintar();
    return fqTexto.renglones(window.pdfjsLib, L.buf.slice(), { password: clave }).then(function (rs) {
      if (!rs.length) { L.est = 'error'; L.err = 'Este PDF no tiene texto: parece una foto o un escaneo. Bajá el resumen en PDF desde tu homebanking.'; return; }
      var lec = fqParsers.leer(rs);
      if (!lec.movs.length) { L.est = 'error'; L.err = 'No encontramos movimientos en este archivo.'; return; }
      var id = huella(lec);
      if (S.L.some(function (x) { return x !== L && x.id === id; })) { S.L.splice(S.L.indexOf(L), 1); toast('Ese archivo ya está en la lista.'); return; }
      L.lec = lec; L.id = id; L.est = 'ok'; L.moneda = 'ARS'; L.buf = null;
    }).catch(function (e) {
      if (e && e.name === 'PasswordException') { L.est = 'clave'; L.claveMal = !!clave; }
      else { L.est = 'error'; L.err = 'No pudimos abrir este archivo. Fijate que sea el PDF original que te da el banco.'; }
    }).then(pintar);
  }
  function agregar(files) {
    var fs = Array.prototype.slice.call(files || []), p = Promise.resolve();
    if (!fs.length) return;
    S.fin = false;
    fs.slice(0, 12).forEach(function (f) {
      var L = { n: f.name, est: 'leyendo' };
      if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { L.est = 'error'; L.err = 'Por ahora leemos archivos PDF. Si tu banco te da Excel o CSV, avisanos y lo sumamos.'; S.L.push(L); return; }
      if (f.size > 25e6) { L.est = 'error'; L.err = 'El archivo es demasiado grande para ser un resumen.'; S.L.push(L); return; }
      S.L.push(L);
      p = p.then(function () { return f.arrayBuffer(); }).then(function (b) { L.buf = new Uint8Array(b); return leer(L); }).catch(function () { L.est = 'error'; L.err = 'No pudimos leer el archivo.'; pintar(); });
    });
    pintar();
  }

  /* ---------- cuentas ---------- */
  function apr() { var o = {}, k; for (k in S.apr) o[k] = S.apr[k]; for (k in S.man) o[k] = S.man[k]; return o; }
  function moneda(v, L) { return v.u || L.moneda || 'ARS'; }
  function pesos(v, L) { return moneda(v, L) === 'USD' ? v.m * S.fx : v.m; }
  function mesMov(v, L) { return S.imput === 'cierre' && L.lec.cierre ? L.lec.cierre.slice(0, 7) : R.mesDe(v, L.lec); }
  function listas() { return S.L.filter(function (L) { return L.est === 'ok'; }); }
  function nombreRubro(c) {
    var n = null; ['i', 'c', 'd'].forEach(function (g) { S.rub[g].forEach(function (x) { if (x[0] === c) n = x[1]; }); });
    return n || (R.NUEVOS[c] ? R.NUEVOS[c][1] : c);
  }
  function esRubroIngreso(c) { var cod = R.codigos(S.rub); return (cod[c] || (R.NUEVOS[c] || [])[0]) === 'i'; }
  /* Movimientos agrupados por comercio: una decisión por comercio, no por renglón. */
  function grupos() {
    var G = {}, A = apr();
    listas().forEach(function (L) {
      L.lec.movs.forEach(function (v) {
        var c = R.clasificar(v, S.rub, A), lk = R.claveDe(v), key = (v.k === 'pago' ? 'p|' : '') + lk;
        var g = G[key] || (G[key] = { key: key, lk: lk, nom: R.nombre(v.d), n: 0, ars: 0, usd: 0, f0: v.f, f1: v.f, q: null, c: c.c, por: c.por, motivo: c.motivo || '', pago: v.k === 'pago', ing: R.esIngreso(v) });
        g.n++; if (moneda(v, L) === 'USD') g.usd += v.m; else g.ars += v.m;
        if (v.f && (!g.f0 || v.f < g.f0)) g.f0 = v.f; if (v.f && (!g.f1 || v.f > g.f1)) g.f1 = v.f;
        if (v.q) g.q = v.q;
      });
    });
    return Object.keys(G).map(function (k) { var g = G[k]; g.pesos = g.ars + g.usd * S.fx; return g; }).sort(function (a, b) { return Math.abs(b.pesos) - Math.abs(a.pesos) || (a.nom < b.nom ? -1 : 1); });
  }
  function hayUsd() { var A = apr(); return listas().some(function (L) { return L.lec.movs.some(function (v) { return moneda(v, L) === 'USD' && R.clasificar(v, S.rub, A).c !== null; }); }); }
  function resultado() {
    var A = apr(), fuentes = [], nuevos = {}, tot = { g: 0, i: 0 }, meses = {};
    listas().forEach(function (L) {
      var filas = L.lec.movs.map(function (v) { var c = R.clasificar(v, S.rub, A); return { mes: mesMov(v, L), c: c.c, pesos: pesos(v, L), inc: c.c !== null }; });
      var s = R.sumar(filas, S.rub);
      s.nuevos.forEach(function (n) { nuevos[n[1]] = n; });
      Object.keys(s.meses).forEach(function (m) { meses[m] = meses[m] || {}; Object.keys(s.meses[m]).forEach(function (c) { var v = s.meses[m][c]; meses[m][c] = (meses[m][c] || 0) + v; if (esRubroIngreso(c)) tot.i += v; else tot.g += v; }); });
      if (Object.keys(s.meses).length) fuentes.push({ id: L.id, n: etiqueta(L), m: s.meses });
    });
    return { fuentes: fuentes, nuevos: Object.keys(nuevos).map(function (k) { return nuevos[k]; }), tot: tot, meses: meses };
  }
  function etiqueta(L) {
    var l = L.lec, fs = l.movs.map(function (v) { return v.f; }).filter(Boolean).sort();
    return l.nombre + (l.cierre ? ' · cierre ' + dma(l.cierre) : fs.length ? ' · ' + dma(fs[0]) + (fs[fs.length - 1] !== fs[0] ? ' al ' + dma(fs[fs.length - 1]) : '') : '');
  }
  function leerFx(t) {
    t = String(t || '').replace(/[^\d.,]/g, '');
    var v = /,/.test(t) ? parseFloat(t.replace(/\./g, '').replace(',', '.')) : /^\d+\.\d{1,2}$/.test(t) ? parseFloat(t) : parseFloat(t.replace(/\./g, ''));
    return isFinite(v) && v > 0 && v < 1e7 ? v : 0;
  }

  /* ---------- pantalla ---------- */
  function toast(t) {
    var o = $('.toast'); if (o) o.remove();
    var e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.textContent = t; document.body.appendChild(e);
    setTimeout(function () { if (e.isConnected) e.remove(); }, 2800);
  }
  function opciones(sel, ingPrimero) {
    var cod = R.codigos(S.rub), gc = S.rub.c.slice(), gi = S.rub.i.slice();
    if (!cod.otr) gc.push(['otr', 'Otros gastos']); if (!cod.oin) gi.push(['oin', 'Otros ingresos']);
    var G = [['Gastos corrientes', gc], ['Gastos discrecionales', S.rub.d], ['Ingresos', gi]];
    if (ingPrimero) G.unshift(G.pop());
    return G.map(function (g) { return g[1].length ? '<optgroup label="' + esc(g[0]) + '">' + g[1].map(function (c) { return '<option value="' + esc(c[0]) + '"' + (c[0] === sel ? ' selected' : '') + '>' + esc(c[1]) + '</option>'; }).join('') + '</optgroup>' : ''; }).join('') + '<option value=""' + (sel === null ? ' selected' : '') + '>No sumar</option>';
  }
  function filaGrupo(g) {
    var det = g.n === 1 ? dm(g.f0) + (g.q ? ' · cuota ' + g.q[0] + ' de ' + g.q[1] : '') : g.n + ' movimientos · ' + dm(g.f0) + (g.f1 !== g.f0 ? ' al ' + dm(g.f1) : '');
    if (g.usd) det += ' · U$S ' + nf(Math.abs(g.usd), 2);
    var imp = g.usd && !S.fx ? (g.ars ? ars(g.ars) + ' + ' : '') + 'U$S ' + nf(Math.abs(g.usd), 2) : ars(g.pesos);
    return '<div class="g"><div class="g1"><b>' + esc(g.nom) + '</b><span class="im' + (g.pesos < 0 || (g.usd < 0 && !g.ars) ? ' ng' : '') + '">' + imp + '</span></div><div class="g2"><span class="dt">' + esc(g.pago ? g.motivo : det) + '</span>' +
      (g.pago ? '' : '<select data-lk="' + esc(g.lk) + '" data-n="' + g.n + '" data-nom="' + esc(g.nom) + '" aria-label="Rubro de ' + esc(g.nom) + '">' + opciones(g.c, g.ing) + '</select>') + '</div></div>';
  }
  function pintarArchivos() {
    $('#arch').innerHTML = S.L.map(function (L, i) {
      var q = '<button type="button" class="ar-q" data-q="' + i + '">Quitar</button>';
      if (L.est === 'leyendo') return '<div class="ar"><div class="ar-n"><b><span class="spin"></span>Leyendo…</b></div><div class="ar-d">' + esc(L.n) + '</div></div>';
      if (L.est === 'clave') return '<div class="ar"><div class="ar-n"><b>Este PDF tiene clave</b>' + q + '</div><div class="ar-d">' + esc(L.n) + '</div><div class="ar-c ' + (L.claveMal ? 'av' : 'nu') + '"><i>!</i><span>' + (L.claveMal ? 'Esa clave no abre el archivo. Probá de nuevo.' : 'Muchos bancos usan tu número de documento. La clave se usa solo acá para abrirlo.') + '</span></div><form class="ar-f" data-clave="' + i + '"><input type="password" autocomplete="off" aria-label="Clave del PDF" placeholder="Clave del PDF"><button type="submit" class="pr">Abrir</button></form></div>';
      if (L.est === 'error') return '<div class="ar"><div class="ar-n"><b>No lo pudimos leer</b>' + q + '</div><div class="ar-d">' + esc(L.n) + '</div><div class="ar-c av"><i>!</i><span>' + esc(L.err) + '</span></div></div>';
      var l = L.lec, c = l.control, mal = c.filter(function (x) { return !x.ok; }), h = '';
      if (S.ya[L.id]) h += '<div class="ar-c nu"><i>i</i><span>Ya cargaste este resumen' + (/^\d{4}-\d{2}-\d{2}/.test(S.ya[L.id]) ? ' el ' + dma(S.ya[L.id]) : '') + '. Si lo pasás de nuevo, reemplaza al anterior.</span></div>';
      if (c.length && !mal.length) h += '<div class="ar-c ok"><i>✓</i><span>Los importes coinciden con los totales del resumen.</span></div>';
      else if (mal.length) h += '<div class="ar-c av"><i>!</i><span>Hay una diferencia con los totales del resumen (' + esc(mal[0].que.toLowerCase()) + ': leímos ' + ars(mal[0].leido) + ' y el resumen dice ' + ars(mal[0].esperado) + '). Revisá los importes.</span></div>';
      l.avisos.forEach(function (a) { h += '<div class="ar-c ' + (l.formato === 'general' ? 'av' : 'nu') + '"><i>' + (l.formato === 'general' ? '!' : 'i') + '</i><span>' + esc(a) + '</span></div>'; });
      return '<div class="ar"><div class="ar-n"><b>' + esc(l.nombre) + '</b>' + q + '</div><div class="ar-d">' + esc(L.n) + ' · ' + (l.cierre ? 'cierre ' + dma(l.cierre) + ' · ' : '') + l.movs.length + ' movimientos</div>' + h + '</div>';
    }).join('');
  }
  function pintarAjustes() {
    var Ls = listas(), h = '';
    if (hayUsd()) h += '<div><label for="fx">Valor del dólar para pasar tus consumos a pesos</label><input id="fx" type="text" inputmode="decimal" autocomplete="off" value="' + esc(S.fxTxt) + '"' + (S.fx ? '' : ' class="er"') + ' placeholder="Por ejemplo 1.500"><small>' + (S.mep ? 'Tomamos el dólar MEP de tu tablero. Cambialo si pagaste a otro valor.' : 'Poné el valor al que pagaste los consumos en dólares.') + '</small></div>';
    if (Ls.some(function (L) { return L.lec.cierre; })) h += '<div><label for="imp">A qué mes va cada gasto de la tarjeta</label><select id="imp"><option value="fecha"' + (S.imput === 'fecha' ? ' selected' : '') + '>Al mes de la compra</option><option value="cierre"' + (S.imput === 'cierre' ? ' selected' : '') + '>Todo al mes en que cierra el resumen</option></select><small>Las cuotas y los cargos del banco van siempre al mes del resumen.</small></div>';
    Ls.forEach(function (L) {
      if (L.lec.movs.some(function (v) { return !v.u; })) h += '<div><label for="mon' + S.L.indexOf(L) + '">Moneda de la cuenta (' + esc(L.n) + ')</label><select id="mon' + S.L.indexOf(L) + '" data-mon="' + S.L.indexOf(L) + '"><option value="ARS"' + (L.moneda === 'ARS' ? ' selected' : '') + '>Pesos</option><option value="USD"' + (L.moneda === 'USD' ? ' selected' : '') + '>Dólares</option></select></div>';
    });
    $('#aj').innerHTML = h ? '<div class="aj">' + h + '</div>' : '';
  }
  function pintarRevision() {
    var G = grupos(), pend = G.filter(function (g) { return g.por === 'sin'; }), no = G.filter(function (g) { return g.c === null; }), cl = G.filter(function (g) { return g.c !== null && g.por !== 'sin'; }), h = '';
    if (pend.length) h += '<div class="sec"><h3>Para revisar <em>' + pend.length + '</em></h3><p>No reconocimos ' + (pend.length === 1 ? 'este comercio' : 'estos comercios') + '. Elegí el rubro; si no, se ' + (pend.length === 1 ? 'suma' : 'suman') + ' como «' + esc(nombreRubro(pend[0].c)) + '».</p><div class="pend">' + pend.map(filaGrupo).join('') + '</div></div>';
    if (cl.length) {
      var por = {}; cl.forEach(function (g) { (por[g.c] = por[g.c] || { c: g.c, t: 0, n: 0, gs: [] }).gs.push(g); por[g.c].t += g.pesos; por[g.c].n += g.n; });
      var rs = Object.keys(por).map(function (k) { return por[k]; }).sort(function (a, b) { return (esRubroIngreso(a.c) - esRubroIngreso(b.c)) || Math.abs(b.t) - Math.abs(a.t); });
      var mx = Math.max.apply(null, rs.map(function (r) { return Math.abs(r.t); }).concat([1]));
      h += '<div class="sec"><h3>' + (pend.length ? 'Ya clasificado' : 'Por rubro') + '</h3><p>Tocá un rubro para ver el detalle o cambiarlo.</p>' + rs.map(function (r) {
        var ing = esRubroIngreso(r.c);
        return '<details class="rb' + (ing ? ' in' : '') + '" data-r="' + esc(r.c) + '"' + (S.open[r.c] ? ' open' : '') + '><summary><span class="rn">' + esc(nombreRubro(r.c)) + '<em>' + r.n + '</em></span><span class="rt">' + ars(ing ? -r.t : r.t) + '</span><span class="rbar"><i data-w="' + Math.max(2, Math.round(Math.abs(r.t) / mx * 100)) + '"></i></span></summary><div class="in-g">' + r.gs.map(filaGrupo).join('') + '</div></details>';
      }).join('') + '</div>';
    }
    if (no.length) h += '<div class="sec"><h3>No se suma</h3><details class="rb" data-r="_no"' + (S.open._no ? ' open' : '') + '><summary><span class="rn">Pagos del resumen y lo que excluiste<em>' + no.reduce(function (s, g) { return s + g.n; }, 0) + '</em></span><span class="rt"></span></summary><div class="in-g">' + no.map(filaGrupo).join('') + '</div></details></div>';
    $('#rev').innerHTML = h;
    Array.prototype.forEach.call($('#rev').querySelectorAll('.rbar i'), function (i) { i.style.width = i.dataset.w + '%'; });
    return pend.length;
  }
  function pintarPie(pend) {
    var r = resultado(), ms = Object.keys(r.meses).sort(), falta = hayUsd() && !S.fx, t;
    if (falta) t = '<span class="er">Falta el valor del dólar para sumar los consumos en dólares.</span>';
    else if (!ms.length) t = 'No hay nada para sumar.';
    else {
      var donde = ms.length === 1 ? fmes(ms[0]) : ms.length === 2 ? fmes(ms[0], ms[0].slice(0, 4) === ms[1].slice(0, 4)) + ' y ' + fmes(ms[1]) : ms.length + ' meses, de ' + fmes(ms[0], ms[0].slice(0, 4) === ms[ms.length - 1].slice(0, 4)) + ' a ' + fmes(ms[ms.length - 1]);
      t = 'Sumás ' + (r.tot.g ? '<b>' + ars(r.tot.g) + '</b> de gastos' : '') + (r.tot.g && r.tot.i ? ' y ' : '') + (r.tot.i ? '<b>' + ars(r.tot.i) + '</b> de ingresos' : '') + ' en ' + donde + '.';
      if (pend) t += ' ' + (pend === 1 ? 'Queda 1 comercio' : 'Quedan ' + pend + ' comercios') + ' sin rubro.';
    }
    $('#pie-t').innerHTML = t;
    $('#ok').disabled = falta || !ms.length || S.L.some(function (L) { return L.est === 'leyendo'; });
    $('#ok').textContent = S.emb && S.padre ? 'Pasar a mi planilla' : 'Ver cómo queda';
  }
  function pintar() {
    var hay = S.L.length > 0;
    $('#v-ini').hidden = hay || S.fin; $('#v-rev').hidden = !hay || S.fin; $('#v-fin').hidden = !S.fin;
    $('#tit').textContent = S.fin ? 'Listo' : hay ? 'Revisá y confirmá' : 'Cargar un resumen';
    if (S.fin || !hay) { $('#pie').hidden = true; return; }
    pintarArchivos();
    var ok = listas().length > 0;
    $('#aj').hidden = !ok; $('#rev').hidden = !ok; $('#pie').hidden = !ok;
    if (ok) { pintarAjustes(); pintarPie(pintarRevision()); } else { $('#aj').innerHTML = ''; $('#rev').innerHTML = ''; }
  }
  function terminar() {
    var r = resultado();
    if (!r.fuentes.length) return;
    S.fin = true;
    var ms = Object.keys(r.meses).sort().reverse(), h;
    recordar();
    if (alPadre({ t: 'resultado', fuentes: r.fuentes, nuevos: r.nuevos })) {
      h = '<div class="fin"><h2>Ya está en tu planilla</h2><p class="lead">Sumamos ' + (r.tot.g ? ars(r.tot.g) + ' de gastos' : '') + (r.tot.g && r.tot.i ? ' y ' : '') + (r.tot.i ? ars(r.tot.i) + ' de ingresos' : '') + '.</p></div>';
    } else {
      h = '<div class="fin"><h2>Así queda en tu planilla</h2><p class="lead">Para guardarlo, abrí esta pantalla desde «Mis ingresos y gastos» en tu tablero.</p><table class="rs">' + ms.map(function (m) {
        var cs = Object.keys(r.meses[m]).sort(function (a, b) { return (esRubroIngreso(a) - esRubroIngreso(b)) || r.meses[m][b] - r.meses[m][a]; });
        return '<tr><th colspan="2">' + esc(may(fmes(m))) + '</th></tr>' + cs.map(function (c) { return '<tr><td>' + esc(nombreRubro(c)) + '</td><td' + (esRubroIngreso(c) ? ' class="ng"' : '') + '>' + ars(r.meses[m][c]) + '</td></tr>'; }).join('');
      }).join('') + '</table><p><button type="button" class="lk" id="otra">Volver a la revisión</button></p></div>';
    }
    $('#v-fin').innerHTML = h; pintar(); window.scrollTo(0, 0);
  }

  /* ---------- eventos ---------- */
  var pend_ = 0;
  function luego() { if (pend_) return; pend_ = setTimeout(function () { pend_ = 0; pintar(); }, 0); }   // fuera del evento: el campo que cambió puede estar perdiendo el foco
  $('#pick').onclick = $('#mas').onclick = function () { $('#f').value = ''; $('#f').click(); };
  $('#f').onchange = function () { agregar(this.files); };
  $('#x').onclick = function () { alPadre({ t: 'cerrar' }); };
  $('#ok').onclick = terminar;
  var drop = $('#drop');
  ['dragenter', 'dragover'].forEach(function (ev) { document.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('on'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { document.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('on'); }); });
  document.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files) agregar(e.dataTransfer.files); });
  document.addEventListener('click', function (e) {
    var q = e.target.closest('[data-q]'); if (q) { S.L.splice(+q.dataset.q, 1); pintar(); return; }
    if (e.target.id === 'otra') { S.fin = false; pintar(); }
  });
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('[data-clave]'); if (!f) return;
    e.preventDefault(); var L = S.L[+f.dataset.clave], v = f.querySelector('input').value; if (L && v) leer(L, v);
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset && t.dataset.lk !== undefined) {
      S.man[t.dataset.lk] = t.value;
      if (+t.dataset.n > 1) toast('Aplicado a los ' + t.dataset.n + ' movimientos de ' + t.dataset.nom + '.');
      luego(); return;
    }
    if (t.id === 'imp') { S.imput = t.value === 'cierre' ? 'cierre' : 'fecha'; luego(); return; }
    if (t.dataset && t.dataset.mon !== undefined) { var L = S.L[+t.dataset.mon]; if (L) L.moneda = t.value === 'USD' ? 'USD' : 'ARS'; luego(); return; }
    if (t.id === 'fx') { S.fxTxt = t.value; S.fx = leerFx(t.value); if (S.fx) S.fxTxt = nf(S.fx, 2); luego(); }
  });
  document.addEventListener('toggle', function (e) { var d = e.target; if (d && d.dataset && d.dataset.r) S.open[d.dataset.r] = d.open; }, true);

  if (window.pdfjsLib) window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js';
  if (!S.emb && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) document.body.classList.add('dk');
  pintar();
  if (S.emb) window.parent.postMessage({ fq: 'lector', t: 'listo', v: 1 }, '*');
})();
