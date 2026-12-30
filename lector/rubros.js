/* Clasificación de movimientos por rubro de la planilla y suma por mes. Todo local, sin red. */
(function (root) {
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }
  /* Clave del comercio: sin prefijos de pasarela ni códigos, para recordar lo que el cliente corrige. */
  function clave(d) {
    var s = norm(d).replace(/^(merpago|mercadopago|mercado pago|mp|payu\*ar|payu|dlo|paypal|pp|sq|goc)\s*\*\s*/, '').replace(/\*/g, ' ');
    var ws = s.replace(/[^a-z0-9./& -]/g, ' ').split(' ').filter(function (w) { return w && !/\d/.test(w) && !/^[-./&]+$/.test(w); });
    return (ws.slice(0, 4).join(' ') || norm(d).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 40);
  }
  /* Los ingresos se recuerdan aparte de los gastos (un mismo nombre puede cobrar y pagar). */
  function esIngreso(mov) { return mov.k === 'ingreso' || (mov.k === 'debito' && mov.m < 0); }
  function claveDe(mov) { return (esIngreso(mov) ? '+' : '') + clave(mov.d); }
  /* Nombre para mostrar: los cargos del banco con palabras claras; el resto, el comercio sin códigos. */
  var ETIQ = [
    [/\bcr\.? ?rg ?5617/, 'Devolución de percepción (RG 5617)'], [/\bdb\.? ?rg ?5617/, 'Percepción a cuenta de impuestos (RG 5617)'],
    [/iva rg ?4240/, 'IVA de servicios digitales'], [/iibb percep|percep.{0,12}iibb|ingresos brutos/, 'Percepción de Ingresos Brutos'],
    [/impuesto de sellos/, 'Impuesto de sellos'], [/intereses financ/, 'Intereses de financiación'], [/^db\.? ?iva/, 'IVA'],
    [/^su pago en pesos/, 'Tu pago en pesos'], [/^su pago en (usd|dolares)/, 'Tu pago en dólares'], [/^acredit\.? ?intereses/, 'Intereses acreditados']
  ];
  function nombre(d) {
    var n = norm(d), i;
    for (i = 0; i < ETIQ.length; i++) if (ETIQ[i][0].test(n)) return ETIQ[i][1];
    var c = clave(d); return c ? c.charAt(0).toUpperCase() + c.slice(1) : String(d || '').slice(0, 40);
  }
  var REGLAS = [
    ['sal', /swiss ?medical|osde|galeno|medife|omint|sancor salud|asoc mutual sanc|prevencion salud|farmac|hospital|clinica|sanatorio|laboratorio|odontolog|optica|kinesi|psicolog|\bmedic/],
    ['imp', /seguro|san cristobal|sancor seg|federacion patronal|la segunda|zurich|allianz|mapfre|triunfo coop|impuesto|iibb|iva rg|percep|\bdb\.? ?rg|\bcr\.? ?rg|\bdb iva|sellos|intereses financ|arba|afip|\barca\b|patente|municipal|\babl\b|inmobiliario|cajas de seguridad|comision|mantenimiento de cuenta/],
    ['tra', /\bypf\b|shell|axion|puma energy|\bgulf\b|petrobras|combustible|estacion de serv|\bgnc\b|uber|\bubr\b|cabify|\bdidi\b|peaje|autopista|aubasa|ausol|telepase|\bsube\b|estacionamiento|parking|nafta/],
    ['tel', /personal flow|\bpersonal\b|\bclaro\b|movistar|telecom|\bflow\b|fibertel|telecentro|directv|cablevision|iplan|starlink/],
    ['egl', /edenor|edesur|\beden\b|\bedea\b|edelap|\bepe\b|\bepec\b|metrogas|naturgy|camuzzi|litoral gas|ecogas|\baysa\b|\babsa\b|aguas /],
    ['div', /netflix|spotify|disney|\bhbo\b|max\.com|prime video|youtube|paramount|star ?plus|crunchyroll|twitch|\bcine|hoyts|cinemark|showcase|teatro|ticketek|passline|entradas|steam|playstation|xbox|nintendo|gimnasio|megatlon|sportclub|cervec|\bbar\b|\bpub\b|boliche/],
    ['com', /carrefour|\bcoto\b|jumbo|\bdisco\b|\bvea\b|dia tienda|chango ?mas|la an.{0,2}nima|walmart|makro|\bvital\b|supermerc|almacen|carnicer|verduler|panader|fiambrer|granja|pedidos ?ya|rappi|restaur|\bresto\b|parrilla|\bcafe|helad|pizz|burger|mc ?donald|mostaza|sushi|empanad|rotiser|cantina|gastro|\bmarket\b|minimarket|kiosco|despensa|autoservicio|\bpan\b/],
    ['tec', /apple\.com|apple store|google|microsoft|anthropic|openai|chatgpt|claude|\baws\b|amazon web|dropbox|icloud|adobe|canva|notion|github|istore|iplace|maccenter|compumundo|garbarino|fravega|musimundo|electro/],
    ['via', /hotel|airbnb|booking|despegar|aerolineas|latam|flybondi|jetsmart|almundo|turismo|hosteria|caban|rentacar|hertz|\bavis\b|assist ?card/],
    ['ves', /\bzara\b|h&m|\bnike\b|adidas|dexter|grimoldi|indumentaria|calzado|lacoste|levis/],
    ['edu', /colegio|universidad|instituto|udemy|coursera|platzi|domestika|libreria|\bcurso|capacitacion/],
    ['viv', /expensas|alquiler|inmobiliaria|consorcio/],
    ['mue', /\beasy\b|sodimac|muebl|colchon|bazar|pintureria|ferreter|corralon|blaisten/],
    ['ser', /taller|neumatic|lubricentro|gomeria|repuestos/]
  ];
  var ING = [['sue', /haberes|sueldo|remuneracion|aguinaldo|\bsac\b/], ['alq', /alquiler/], ['ren', /interes|dividendo|renta|cupon|amortizacion|plazo fijo/]];
  var NUEVOS = { otr: ['c', 'Otros gastos'], oin: ['i', 'Otros ingresos'] };
  /* rubros: { i: [[cod, nombre]], c: [...], d: [...] } de la planilla del cliente. */
  function codigos(rubros) { var o = {}; ['i', 'c', 'd'].forEach(function (g) { (rubros[g] || []).forEach(function (c) { o[c[0]] = g; }); }); return o; }
  /* Devuelve { c: código de rubro o null si no va a la planilla, por: 'regla'|'aprendido'|'tipo'|'sin', motivo } */
  function clasificar(mov, rubros, aprendido) {
    var cod = codigos(rubros), d = norm(mov.d), k = claveDe(mov), i;
    if (mov.k === 'pago') return { c: null, por: 'tipo', motivo: 'Pago del resumen: no es un gasto' };
    if (aprendido && typeof aprendido[k] === 'string') {
      if (aprendido[k] === '') return { c: null, por: 'aprendido', motivo: 'Elegiste no sumarlo' };
      if (cod[aprendido[k]] || NUEVOS[aprendido[k]]) return { c: aprendido[k], por: 'aprendido' };
    }
    if (esIngreso(mov)) {
      for (i = 0; i < ING.length; i++) if (ING[i][1].test(d) && cod[ING[i][0]]) return { c: ING[i][0], por: 'regla' };
      return { c: 'oin', por: 'sin' };
    }
    if (/pago (de )?(tarjeta|visa|master|amex)|liquidacion tarj|pago tc\b/.test(d) && mov.k === 'debito') return { c: null, por: 'tipo', motivo: 'Pago de tarjeta: los consumos se cargan con el resumen de la tarjeta' };
    if (mov.k === 'cargo') return { c: cod.imp ? 'imp' : 'otr', por: 'tipo' };
    for (i = 0; i < REGLAS.length; i++) if (REGLAS[i][1].test(d)) return { c: cod[REGLAS[i][0]] ? REGLAS[i][0] : 'otr', por: 'regla' };
    return { c: 'otr', por: 'sin' };
  }
  /* Mes de la planilla al que va un movimiento. */
  function mesDe(mov, lec) { var cuotaVieja = mov.q && mov.q[0] > 1; var f = (cuotaVieja || mov.k === 'cargo' || !mov.f) && lec.cierre ? lec.cierre : (mov.f || lec.cierre); return f ? f.slice(0, 7) : null; }
  /* filas: [{ mes, c, pesos, inc }] -> { meses: { 'YYYY-MM': { cod: pesos } }, nuevos: [[grupo, cod, nombre]] } */
  function sumar(filas, rubros) {
    var cod = codigos(rubros), meses = {}, nuevos = {};
    filas.forEach(function (f) {
      if (!f.inc || !f.c || !f.mes || !isFinite(f.pesos)) return;
      if (!cod[f.c] && NUEVOS[f.c]) nuevos[f.c] = [NUEVOS[f.c][0], f.c, NUEVOS[f.c][1]];
      var g = cod[f.c] || (NUEVOS[f.c] || [])[0]; if (!g) return;
      var v = g === 'i' ? -f.pesos : f.pesos;                      // ingresos llegan como montos negativos
      meses[f.mes] = meses[f.mes] || {}; meses[f.mes][f.c] = Math.round(((meses[f.mes][f.c] || 0) + v) * 100) / 100;
    });
    Object.keys(meses).forEach(function (m) { Object.keys(meses[m]).forEach(function (c) { meses[m][c] = Math.round(meses[m][c]); if (!meses[m][c]) delete meses[m][c]; }); });
    return { meses: meses, nuevos: Object.keys(nuevos).map(function (c) { return nuevos[c]; }) };
  }
  root.fqRubros = { clasificar: clasificar, nombre: nombre, clave: clave, claveDe: claveDe, esIngreso: esIngreso, codigos: codigos, mesDe: mesDe, sumar: sumar, NUEVOS: NUEVOS, norm: norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.fqRubros;
})(typeof self !== 'undefined' ? self : globalThis);
