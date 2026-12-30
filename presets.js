/* Valores, presets incluidos y lectura de archivos .xmp, .cube y .json */
(function () {
  'use strict';

  const COLORES = ['Rojo', 'Naranja', 'Amarillo', 'Verde', 'Aguamarina', 'Azul', 'Morado', 'Magenta'];
  const INGLES = ['Red', 'Orange', 'Yellow', 'Green', 'Aqua', 'Blue', 'Purple', 'Magenta'];

  // Valor neutro de cada ajuste
  const NEUTRO = {
    exposicion: 0, contraste: 0, luces: 0, sombras: 0, blancos: 0, negros: 0,
    temperatura: 0, tinte: 0, intensidad: 0, saturacion: 0,
    gsTono: 170, gsSat: 0, gmTono: 170, gmSat: 0, glTono: 32, glSat: 0,
    halo: 0, haloTam: 50, haloTono: 14, umbral: 68,
    suavidad: 0, movimiento: 0, angulo: 0, grano: 0, granoTam: 35, lavado: 0, vineta: 0
  };
  for (let i = 0; i < 8; i++) { NEUTRO['tono' + i] = 0; NEUTRO['sat' + i] = 0; NEUTRO['lum' + i] = 0; }

  // Estos describen cómo es un efecto, no cuánto se aplica: la intensidad del preset no los toca
  const FIJOS = new Set(['gsTono', 'gmTono', 'glTono', 'haloTam', 'haloTono', 'umbral', 'angulo', 'granoTam']);

  /* LUT del look nocturno: sombras verde azuladas y luces naranjas */
  function lutCine(dia) {
    const n = 33, d = new Float32Array(n * n * n * 3), s = x => Math.min(1, Math.max(0, x));
    let j = 0;
    for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) {
      const a = [r, g, b].map(x => Math.pow(x / (n - 1), 2.2));
      const L = a[0] * .25 + a[1] * .6 + a[2] * .15;
      let w = s((a[0] - a[2]) / (a[0] + .03) * 1.5 - .45); w = w * w * (3 - 2 * w) * s(L * (dia ? 3 : 8));
      const frio = dia ? [.42, 1, .88] : [.55, 1, .9], calido = dia ? [.30, .168, .066] : [.8925, .629, .357];
      const base = dia ? .07 + .14 * L : .62 + .38 * L, k = dia ? 1.45 : 1.35;
      const o = a.map((x, i) => {
        let y = (x * .45 + L * .55) * frio[i] * base * (1 - w) + x * calido[i] * w;
        y = 1 - Math.exp(-y * k); if (!dia) y = y / (1 - Math.exp(-k)) * .97;
        return Math.pow(s(y), 1 / 2.2);
      });
      const m = Math.pow(1 - Math.max(...o), 2.5), t = [.018, .046, .042];
      for (let i = 0; i < 3; i++) d[j++] = s(o[i] * .96 + m * t[i]);
    }
    return { n, datos: d };
  }

  const INCLUIDOS = [
    { id: 'original', nombre: 'Original', v: {} },
    { id: 'cine-noche', nombre: 'Cine noche', lut: 'cine-noche', v: { halo: 55, umbral: 66, suavidad: 22, grano: 42, lavado: 25, vineta: -14 } },
    { id: 'dia-noche', nombre: 'Día a noche', lut: 'dia-noche', v: { halo: 45, umbral: 60, suavidad: 20, grano: 42, lavado: 25, vineta: -22 } },
    { id: 'tranvia', nombre: 'Tranvía', lut: 'cine-noche', v: { exposicion: -.2, halo: 50, umbral: 62, haloTam: 60, suavidad: 14, movimiento: 32, angulo: 4, grano: 50, granoTam: 45, lavado: 35 } },
    { id: 'neon', nombre: 'Neón', v: { exposicion: -.35, contraste: 18, sombras: -10, saturacion: 12, gsTono: 185, gsSat: 45, glTono: 345, glSat: 25, halo: 85, haloTono: 4, haloTam: 70, umbral: 60, suavidad: 26, grano: 35 } },
    { id: 'atardecer', nombre: 'Atardecer', v: { temperatura: 22, contraste: -8, luces: -30, gsTono: 215, gsSat: 26, glTono: 34, glSat: 40, halo: 25, umbral: 80, suavidad: 8, grano: 28, lavado: 45 } },
    { id: 'byn', nombre: 'Blanco y negro', v: { saturacion: -100, contraste: 35, negros: -12, grano: 60, granoTam: 45, suavidad: 8, vineta: -25 } }
  ].map(p => ({ curva: null, lut: null, incluido: true, ...p, v: { ...NEUTRO, ...p.v } }));

  /* ---------- Curvas ---------- */

  // Interpolación monótona: pasa por los puntos sin crear ondas
  function trazar(puntos) {
    const s = new Float32Array(256);
    if (!puntos || puntos.length < 2) { for (let i = 0; i < 256; i++) s[i] = i / 255; return s; }
    const p = [...puntos].sort((a, b) => a[0] - b[0]).filter((q, i, l) => !i || q[0] > l[i - 1][0]), n = p.length;
    if (n < 2) return trazar(null);
    const d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
    m.push(d[0]); for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i])); m.push(d[n - 2]);
    for (let x = 0, k = 0; x < 256; x++) {
      let y;
      if (x <= p[0][0]) y = p[0][1]; else if (x >= p[n - 1][0]) y = p[n - 1][1];
      else {
        while (x > p[k + 1][0]) k++;
        const h = p[k + 1][0] - p[k][0], t = (x - p[k][0]) / h, t2 = t * t, t3 = t2 * t;
        y = (2 * t3 - 3 * t2 + 1) * p[k][1] + (t3 - 2 * t2 + t) * h * m[k] + (-2 * t3 + 3 * t2) * p[k + 1][1] + (t3 - t2) * h * m[k + 1];
      }
      s[x] = Math.min(1, Math.max(0, y / 255));
    }
    return s;
  }

  // Une curva general y curvas por canal en una tabla de 256 x RGBA
  function tablaCurva(curva, fuerza) {
    const t = new Float32Array(1024), c = curva || {}, m = trazar(c.m), k = [c.r, c.g, c.b].map(trazar);
    for (let i = 0; i < 256; i++) {
      for (let j = 0; j < 3; j++) {
        const y = m[i] * 255, a = Math.floor(y), b = Math.min(255, a + 1), v = k[j][a] + (k[j][b] - k[j][a]) * (y - a);
        t[i * 4 + j] = i / 255 + (v - i / 255) * fuerza;
      }
      t[i * 4 + 3] = 1;
    }
    return t;
  }

  /* ---------- Archivos ---------- */

  const CRS = 'http://ns.adobe.com/camera-raw-settings/1.0/';

  function leerXmp(texto, nombreArchivo) {
    const doc = new DOMParser().parseFromString(texto, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('el archivo está dañado');
    const crudo = {};
    for (const e of doc.getElementsByTagName('*')) {
      for (const a of e.attributes) if (a.namespaceURI === CRS) crudo[a.localName] ??= a.value;
      if (e.namespaceURI === CRS && !e.children.length) crudo[e.localName] ??= e.textContent.trim();
    }
    if (!Object.keys(crudo).length) throw new Error('no trae ajustes de Lightroom');
    const num = (...ks) => { for (const k of ks) { const x = parseFloat(crudo[k]); if (Number.isFinite(x)) return x; } return 0; };
    const lim = (x, a = -100, b = 100) => Math.min(b, Math.max(a, x));
    const v = { ...NEUTRO };
    v.exposicion = lim(num('Exposure2012', 'Exposure'), -4, 4);
    v.contraste = lim(num('Contrast2012', 'Contrast'));
    v.luces = lim(num('Highlights2012')); v.sombras = lim(num('Shadows2012'));
    v.blancos = lim(num('Whites2012')); v.negros = lim(num('Blacks2012'));
    v.temperatura = lim(num('IncrementalTemperature')); v.tinte = lim(num('IncrementalTint'));
    v.intensidad = lim(num('Vibrance')); v.saturacion = lim(num('Saturation'));
    if (/^true$/i.test(crudo.ConvertToGrayscale || '') || /monochrome/i.test(crudo.Treatment || '')) v.saturacion = -100;
    INGLES.forEach((c, i) => {
      v['tono' + i] = lim(num('HueAdjustment' + c)); v['sat' + i] = lim(num('SaturationAdjustment' + c)); v['lum' + i] = lim(num('LuminanceAdjustment' + c));
    });
    v.gsTono = num('SplitToningShadowHue'); v.gsSat = lim(num('SplitToningShadowSaturation'), 0);
    v.glTono = num('SplitToningHighlightHue'); v.glSat = lim(num('SplitToningHighlightSaturation'), 0);
    v.gmTono = num('ColorGradeMidtoneHue'); v.gmSat = lim(num('ColorGradeMidtoneSat'), 0);
    v.grano = lim(num('GrainAmount'), 0); if (v.grano) v.granoTam = lim(num('GrainSize'), 0);
    v.vineta = lim(num('PostCropVignetteAmount'));
    v.suavidad = lim(-(num('Clarity2012') + num('Texture')) * .4, 0);
    const puntos = n => {
      const e = doc.getElementsByTagNameNS(CRS, n)[0]; if (!e) return null;
      const l = [...e.getElementsByTagNameNS('*', 'li')].map(x => x.textContent.split(',').map(Number)).filter(x => x.length === 2 && x.every(Number.isFinite));
      return l.length > 1 ? l : null;
    };
    const curva = { m: puntos('ToneCurvePV2012'), r: puntos('ToneCurvePV2012Red'), g: puntos('ToneCurvePV2012Green'), b: puntos('ToneCurvePV2012Blue') };
    const ne = doc.getElementsByTagNameNS(CRS, 'Name')[0];
    return { nombre: (ne && ne.textContent.trim()) || nombreArchivo, v, curva: Object.values(curva).some(Boolean) ? curva : null, lut: null };
  }

  function leerCube(texto, nombreArchivo) {
    let n = 0, j = 0, d = null, nombre = nombreArchivo, min = [0, 0, 0], max = [1, 1, 1];
    for (const cruda of texto.split(/\r?\n/)) {
      const l = cruda.trim(); if (!l || l[0] === '#') continue;
      if (/^[-+.\d]/.test(l)) {
        if (!d) throw new Error('no es un LUT 3D');
        const p = l.split(/\s+/).map(Number);
        if (p.length < 3 || p.some(x => !Number.isFinite(x)) || j + 3 > d.length) throw new Error('el archivo está dañado');
        d[j++] = p[0]; d[j++] = p[1]; d[j++] = p[2];
      } else if (/^LUT_3D_SIZE/i.test(l)) {
        n = parseInt(l.split(/\s+/)[1], 10);
        if (!(n >= 2 && n <= 129)) throw new Error('tiene un tamaño no válido');
        d = new Float32Array(n * n * n * 3);
      } else if (/^LUT_1D_SIZE/i.test(l)) throw new Error('es un LUT 1D y solo se aceptan LUT 3D');
      else if (/^TITLE/i.test(l)) nombre = l.replace(/^TITLE\s*/i, '').replace(/^"|"$/g, '').trim() || nombre;
      else if (/^DOMAIN_MIN/i.test(l)) min = l.split(/\s+/).slice(1).map(Number);
      else if (/^DOMAIN_MAX/i.test(l)) max = l.split(/\s+/).slice(1).map(Number);
    }
    if (!d || j !== d.length) throw new Error('está incompleto');
    if (min.some(x => x !== 0) || max.some(x => x !== 1)) throw new Error('usa un rango de color que no se acepta');
    return { nombre: nombre + ' (LUT)', v: { ...NEUTRO }, curva: null, lutDatos: { n, datos: d } };
  }

  const aB64 = f => { const b = new Uint8Array(f.buffer, f.byteOffset, f.byteLength); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
  const deB64 = s => new Float32Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);

  function escribirJson(p, lut) {
    return JSON.stringify({ app: 'revela', version: 1, nombre: p.nombre, v: p.v, curva: p.curva, lut: lut ? { n: lut.n, datos: aB64(lut.datos) } : null });
  }

  function leerJson(texto, nombreArchivo) {
    const o = JSON.parse(texto);
    if (o.app !== 'revela' || typeof o.v !== 'object') throw new Error('no es un preset de Revela');
    const v = { ...NEUTRO };
    for (const k in v) if (Number.isFinite(o.v[k])) v[k] = o.v[k];
    const r = { nombre: String(o.nombre || nombreArchivo).slice(0, 40), v, curva: null };
    if (o.curva) {
      const c = {};
      for (const k of 'mrgb') c[k] = Array.isArray(o.curva[k]) ? o.curva[k].filter(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)) : null;
      r.curva = c;
    }
    if (o.lut) {
      const datos = deB64(o.lut.datos);
      if (!(o.lut.n >= 2 && o.lut.n <= 129) || datos.length !== o.lut.n ** 3 * 3) throw new Error('el archivo está dañado');
      r.lutDatos = { n: o.lut.n, datos };
    }
    return r;
  }

  async function leerArchivo(f) {
    const base = f.name.replace(/\.[^.]+$/, ''), ext = f.name.split('.').pop().toLowerCase(), t = await f.text();
    if (ext === 'xmp') return leerXmp(t, base);
    if (ext === 'cube') return leerCube(t, base);
    if (ext === 'json') return leerJson(t, base);
    throw new Error('solo se aceptan archivos .xmp, .cube y .json');
  }

  /* ---------- Guardado en el dispositivo ---------- */

  const almacen = {
    abrir() {
      return this.p ??= new Promise((si, no) => {
        const r = indexedDB.open('revela', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('presets', { keyPath: 'id' });
        r.onsuccess = () => si(r.result); r.onerror = () => no(r.error);
      });
    },
    async hacer(modo, f) {
      const db = await this.abrir();
      return new Promise((si, no) => {
        const t = db.transaction('presets', modo), r = f(t.objectStore('presets'));
        t.oncomplete = () => si(r.result); t.onerror = t.onabort = () => no(t.error);
      });
    },
    todos() { return this.hacer('readonly', s => s.getAll()); },
    poner(p) { return this.hacer('readwrite', s => s.put(p)); },
    borrar(id) { return this.hacer('readwrite', s => s.delete(id)); }
  };

  window.Presets = { COLORES, NEUTRO, FIJOS, INCLUIDOS, lutCine, tablaCurva, leerArchivo, escribirJson, almacen };
})();
