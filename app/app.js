/* Interfaz de Revela */
(function () {
  'use strict';
  const { COLORES, NEUTRO, FIJOS, INCLUIDOS, lutCine, tablaCurva, leerArchivo, escribirJson, almacen } = window.Presets;
  const $ = id => document.getElementById(id);
  const crear = (tag, props = {}, ...hijos) => { const e = Object.assign(document.createElement(tag), props); e.append(...hijos); return e; };

  const lienzo = $('lienzo'), visor = $('visor'), contenido = $('contenido');
  const GEO = { giro: 0, espejo: false, razon: 'original', cx: .5, cy: .5, zoom: 1 };
  const NOMBRES_RAZON = [['original', 'Original'], ['1', '1:1'], ['0.8', '4:5'], ['0.75', '3:4'], ['0.5625', '9:16'], ['1.7778', '16:9']];

  let motor, foto = null, mios = [], pestana = 'presets', colorActivo = 1, comparando = false;
  let estado = { preset: 'original', fuerza: 100, v: { ...NEUTRO }, geo: { ...GEO } };
  let historial = [], posicion = -1;
  const datosLut = new Map(), lutGpu = new Map();

  try { motor = new window.Motor(lienzo); } catch (e) { $('vacio').replaceChildren(crear('p', { textContent: e.message })); return; }

  /* ---------- Avisos ---------- */
  let relojAviso;
  function avisar(t) { const a = $('aviso'); a.textContent = t; a.hidden = false; clearTimeout(relojAviso); relojAviso = setTimeout(() => (a.hidden = true), 5000); }

  /* ---------- Presets y LUT ---------- */
  const todos = () => [...INCLUIDOS, ...mios];
  const buscar = id => todos().find(p => p.id === id) || INCLUIDOS[0];

  function lutDe(p) {
    if (!p.lut) return null;
    if (!lutGpu.has(p.lut)) {
      if (!datosLut.has(p.lut)) datosLut.set(p.lut, lutCine(p.lut === 'dia-noche'));
      lutGpu.set(p.lut, motor.subirLut(datosLut.get(p.lut)));
    }
    return lutGpu.get(p.lut);
  }

  // La intensidad reduce lo que aporta el preset y respeta los cambios hechos a mano
  function efectivos(v, p, f) {
    const s = {};
    for (const k in NEUTRO) s[k] = FIJOS.has(k) ? v[k] : v[k] - (p.v[k] - NEUTRO[k]) * (1 - f);
    for (const k of ['halo', 'suavidad', 'movimiento', 'grano', 'lavado', 'gsSat', 'gmSat', 'glSat']) s[k] = Math.max(0, s[k]);
    return s;
  }

  /* ---------- Geometría ---------- */
  function medidas(g) {
    const vert = g.giro % 2, W = vert ? foto.alto : foto.ancho, H = vert ? foto.ancho : foto.alto;
    const r = g.razon === 'original' ? W / H : Number(g.razon);
    let w = Math.min(1, r * H / W), h = Math.min(1, W / r / H);
    w /= g.zoom; h /= g.zoom;
    const x = Math.min(1 - w, Math.max(0, g.cx - w / 2)), y = Math.min(1 - h, Math.max(0, g.cy - h / 2));
    return { corte: [x, y, w, h], ancho: w * W, alto: h * H, giro: g.giro, espejo: g.espejo };
  }

  /* ---------- Dibujo ---------- */
  function pintar(ladoMax, p, v, f, geo) {
    const m = medidas(geo), e = Math.min(1, ladoMax / Math.max(m.ancho, m.alto));
    motor.dibujar(Math.max(1, Math.round(m.ancho * e)), Math.max(1, Math.round(m.alto * e)), efectivos(v, p, f), m, tablaCurva(p.curva, f), lutDe(p), f);
  }
  function pintarActual(lado) {
    if (comparando) pintar(lado, INCLUIDOS[0], NEUTRO, 1, estado.geo);
    else pintar(lado, buscar(estado.preset), estado.v, estado.fuerza / 100, estado.geo);
  }
  let pendiente = false;
  function refrescar() {
    if (!foto || pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => {
      pendiente = false; if (!foto) return;
      const m = medidas(estado.geo), W = visor.clientWidth - 8, H = visor.clientHeight - 8, e = Math.min(W / m.ancho, H / m.alto);
      lienzo.style.width = Math.round(m.ancho * e) + 'px'; lienzo.style.height = Math.round(m.alto * e) + 'px';
      pintarActual(Math.min(1800, Math.max(m.ancho, m.alto) * e * Math.min(2, devicePixelRatio || 1)));
    });
  }

  function miniaturas() {
    if (!foto) return;
    const lista = [...contenido.querySelectorAll('.preset')]; if (!lista.length) return;
    const g = { ...estado.geo, razon: '1', zoom: 1 };
    for (const b of lista) {
      const p = buscar(b.dataset.id), c = b.querySelector('canvas');
      pintar(184, p, p.v, 1, g);
      c.getContext('2d').drawImage(lienzo, 0, 0, c.width, c.height);
    }
    const m = medidas(estado.geo); pintarActual(Math.min(1800, Math.max(m.ancho, m.alto))); refrescar();
  }

  /* ---------- Historial ---------- */
  function anotar() {
    const s = JSON.stringify(estado);
    if (historial[posicion] === s) return;
    historial = historial.slice(0, posicion + 1); historial.push(s);
    if (historial.length > 80) historial.shift();
    posicion = historial.length - 1; botones();
  }
  function ir(n) { if (n < 0 || n >= historial.length) return; posicion = n; estado = JSON.parse(historial[n]); botones(); mostrar(); refrescar(); }
  function botones() {
    $('deshacer').disabled = posicion <= 0; $('rehacer').disabled = posicion >= historial.length - 1;
    $('guardar').disabled = $('comparar').disabled = $('compartir').disabled = !foto;
  }

  /* ---------- Controles ---------- */
  const ARCO = 'linear-gradient(90deg,#f33,#fc3,#3d3,#3dd,#36f,#d3d,#f33)';
  const FRIO = 'linear-gradient(90deg,#4d8fe0,#3a4a46,#f0a040)', VERDE = 'linear-gradient(90deg,#4bb866,#3a4a46,#c558b8)';

  function deslizador({ k, t, min = -100, max = 100, paso = 1, pista, leer, poner, base }) {
    leer ??= () => estado.v[k]; poner ??= x => (estado.v[k] = x); base ??= NEUTRO[k];
    const id = 'a-' + k, decimales = paso < 1 ? 1 : 0;
    const i = crear('input', { type: 'range', id, min, max, step: paso }), o = crear('output', { htmlFor: id });
    const caja = crear('div', { className: 'ajuste' }, crear('label', { htmlFor: id, textContent: t }), o, i);
    if (pista) i.style.setProperty('--pista', pista);
    const ver = () => { const x = leer(); o.textContent = (min < 0 && x > 0 ? '+' : '') + x.toFixed(decimales).replace('-0.0', '0.0'); caja.classList.toggle('cambiado', Math.abs(x - base) > 1e-6); };
    i.value = leer(); ver();
    i.addEventListener('input', () => { poner(Number(i.value)); ver(); refrescar(); });
    i.addEventListener('change', anotar);
    i.addEventListener('dblclick', () => { poner(base); i.value = base; ver(); refrescar(); anotar(); });
    return caja;
  }
  const titulo = t => crear('h2', { className: 'titulo', textContent: t });
  const boton = (t, f, clase = '') => { const b = crear('button', { type: 'button', textContent: t, className: clase }); b.addEventListener('click', f); return b; };
  const fila = (...h) => crear('div', { className: 'fila' }, ...h);

  const VISTAS = {
    presets() {
      const tira = crear('div', { className: 'presets' });
      for (const p of todos()) {
        const b = crear('button', { type: 'button', className: 'preset' }, crear('canvas', { width: 184, height: 184 }), p.nombre);
        b.dataset.id = p.id; b.setAttribute('aria-pressed', p.id === estado.preset);
        b.addEventListener('click', () => aplicar(p.id)); tira.append(b);
      }
      const p = buscar(estado.preset), r = [tira];
      if (p.id !== 'original') r.push(deslizador({ k: 'fuerza', t: 'Intensidad del preset', min: 0, leer: () => estado.fuerza, poner: x => (estado.fuerza = x), base: 100 }));
      const f = fila(boton('Importar presets', () => $('archivoPreset').click()), boton('Guardar como preset', guardarPreset));
      if (!p.incluido) f.append(boton('Exportar', () => exportarPreset(p)), boton('Borrar', () => borrarPreset(p)));
      r.push(f, crear('p', { className: 'nota', textContent: 'Acepta presets de Lightroom (.xmp), LUT (.cube) y los que exportes de aquí (.json).' }));
      return r;
    },
    luz: () => [
      deslizador({ k: 'exposicion', t: 'Exposición', min: -4, max: 4, paso: .1 }),
      ...[['contraste', 'Contraste'], ['luces', 'Altas luces'], ['sombras', 'Sombras'], ['blancos', 'Blancos'], ['negros', 'Negros']].map(([k, t]) => deslizador({ k, t }))
    ],
    color() {
      const n = colorActivo, muestras = ['#e5484d', '#f08c3a', '#e8cc3e', '#4db35c', '#3dbdb5', '#4a7fe0', '#8d5cd6', '#d1509f'];
      const tonos = crear('div', { className: 'opciones tonos' });
      COLORES.forEach((c, i) => {
        const b = boton('', () => { colorActivo = i; mostrar(); });
        b.style.setProperty('--tono', muestras[i]); b.setAttribute('aria-label', c); b.title = c; b.setAttribute('aria-pressed', i === n); tonos.append(b);
      });
      return [
        deslizador({ k: 'temperatura', t: 'Temperatura', pista: FRIO }), deslizador({ k: 'tinte', t: 'Matiz', pista: VERDE }),
        deslizador({ k: 'intensidad', t: 'Intensidad' }), deslizador({ k: 'saturacion', t: 'Saturación' }),
        titulo('Color por color: ' + COLORES[n].toLowerCase()), tonos,
        deslizador({ k: 'tono' + n, t: 'Tono' }), deslizador({ k: 'sat' + n, t: 'Saturación' }), deslizador({ k: 'lum' + n, t: 'Luminancia' }),
        ...[['gs', 'Color en las sombras'], ['gm', 'Color en los medios'], ['gl', 'Color en las luces']].flatMap(([k, t]) => [
          titulo(t), deslizador({ k: k + 'Tono', t: 'Tono', min: 0, max: 360, pista: ARCO }), deslizador({ k: k + 'Sat', t: 'Cantidad', min: 0 })])
      ];
    },
    efectos: () => [
      titulo('Resplandor de película'),
      deslizador({ k: 'halo', t: 'Cantidad', min: 0 }), deslizador({ k: 'haloTam', t: 'Tamaño', min: 0 }),
      deslizador({ k: 'haloTono', t: 'Color del resplandor', min: 0, max: 360, pista: ARCO }),
      deslizador({ k: 'umbral', t: 'Desde qué brillo aparece', min: 20 }),
      titulo('Desenfoque'),
      deslizador({ k: 'suavidad', t: 'Suavidad', min: 0 }), deslizador({ k: 'movimiento', t: 'Movimiento', min: 0 }), deslizador({ k: 'angulo', t: 'Ángulo del movimiento', min: -90, max: 90 }),
      titulo('Película'),
      deslizador({ k: 'grano', t: 'Grano', min: 0 }), deslizador({ k: 'granoTam', t: 'Tamaño del grano', min: 0 }),
      deslizador({ k: 'lavado', t: 'Negros lavados', min: 0 }), deslizador({ k: 'vineta', t: 'Viñeta' })
    ],
    recorte() {
      const o = crear('div', { className: 'opciones' }), g = estado.geo;
      const cambiar = c => { Object.assign(estado.geo, c); anotar(); mostrar(); refrescar(); };
      for (const [r, t] of NOMBRES_RAZON) { const b = boton(t, () => cambiar({ razon: r, cx: .5, cy: .5 })); b.setAttribute('aria-pressed', g.razon === r); o.append(b); }
      return [o,
        deslizador({ k: 'zoom', t: 'Acercar', min: 1, max: 4, paso: .1, leer: () => g.zoom, poner: x => (g.zoom = x), base: 1 }),
        fila(boton('Girar', () => cambiar({ giro: (g.giro + 1) % 4, cx: .5, cy: .5 })), boton('Reflejar', () => cambiar({ espejo: !g.espejo })), boton('Restablecer', () => cambiar({ ...GEO }))),
        crear('p', { className: 'nota', textContent: 'Arrastra la foto para elegir qué parte se ve.' })];
    }
  };
  const PESTANAS = [['presets', 'Presets'], ['luz', 'Luz'], ['color', 'Color'], ['efectos', 'Efectos'], ['recorte', 'Recorte']];

  function mostrar() {
    const arriba = contenido.dataset.vista === pestana ? contenido.scrollTop : 0;
    const lado = contenido.dataset.vista === pestana ? contenido.querySelector('.presets')?.scrollLeft || 0 : 0;
    contenido.replaceChildren(...VISTAS[pestana]()); contenido.dataset.vista = pestana; contenido.scrollTop = arriba;
    const tira = contenido.querySelector('.presets'); if (tira) tira.scrollLeft = lado;
    for (const b of $('pestanas').children) { const s = b.dataset.p === pestana; b.setAttribute('aria-selected', s); b.tabIndex = s ? 0 : -1; }
    lienzo.classList.toggle('recortando', pestana === 'recorte');
    if (pestana === 'presets') miniaturas();
  }
  for (const [p, t] of PESTANAS) {
    const b = boton(t, () => { pestana = p; mostrar(); }); b.dataset.p = p; b.setAttribute('role', 'tab'); $('pestanas').append(b);
  }
  $('pestanas').addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
    const i = (PESTANAS.findIndex(x => x[0] === pestana) + d + PESTANAS.length) % PESTANAS.length;
    pestana = PESTANAS[i][0]; mostrar(); $('pestanas').children[i].focus();
  });

  /* ---------- Acciones de presets ---------- */
  function aplicar(id) {
    const p = buscar(id); estado.preset = p.id; estado.fuerza = 100; estado.v = { ...p.v };
    anotar(); mostrar(); refrescar();
    contenido.querySelector('.preset[aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  async function agregar(p, lutDatos) {
    p.id = 'mio-' + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random());
    if (lutDatos) { p.lut = p.id; datosLut.set(p.lut, lutDatos); }
    mios.push(p);
    try { await almacen.poner({ ...p, lutDatos: lutDatos || null }); return p; }
    catch { avisar('El preset funciona, pero este navegador no permitió guardarlo. Expórtalo para no perderlo.'); return p; }
  }

  async function importar(archivos) {
    const malos = []; let ultimo;
    for (const f of archivos) {
      try { const { lutDatos, ...p } = await leerArchivo(f); p.nombre = p.nombre.slice(0, 40); p.lut = null; ultimo = await agregar(p, lutDatos); }
      catch (e) { malos.push(`${f.name}: ${e instanceof SyntaxError ? 'el archivo está dañado' : e.message}`); }
    }
    if (ultimo) { pestana = 'presets'; aplicar(ultimo.id); }
    if (malos.length) avisar('No se pudo importar ' + malos.join('; ') + '.');
  }

  function guardarPreset() {
    const d = $('dialogoNombre'); $('nombrePreset').value = ''; d.returnValue = 'no'; d.showModal();
    d.onclose = async () => {
      const nombre = $('nombrePreset').value.trim(); if (d.returnValue !== 'si' || !nombre) return;
      const base = buscar(estado.preset), f = estado.fuerza / 100;
      const p = { nombre, v: efectivos(estado.v, base, f), curva: null, lut: null };
      if (base.curva) p.curva = f === 1 ? base.curva : aPuntos(tablaCurva(base.curva, f));
      let datos = null;
      if (base.lut) { lutDe(base); datos = mezclarLut(datosLut.get(base.lut), f); }
      const n = await agregar(p, datos); aplicar(n.id); avisar(`"${nombre}" quedó en tus presets.`);
    };
  }
  const aPuntos = t => { const c = { m: null, r: [], g: [], b: [] }; for (let i = 0; i < 256; i += 15) ['r', 'g', 'b'].forEach((k, j) => c[k].push([i, t[i * 4 + j] * 255])); return c; };
  function mezclarLut({ n, datos }, f) {
    const d = new Float32Array(datos.length); let j = 0;
    for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) for (const x of [r, g, b]) { d[j] = x / (n - 1) * (1 - f) + datos[j] * f; j++; }
    return { n, datos: d };
  }

  const limpio = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w .-]+/g, '').trim() || 'preset';
  function exportarPreset(p) { entregar(new Blob([escribirJson(p, p.lut ? datosLut.get(p.lut) : null)], { type: 'application/json' }), limpio(p.nombre) + '.json'); }
  async function borrarPreset(p) {
    if (!confirm(`¿Borrar "${p.nombre}"? No se puede deshacer.`)) return;
    try { await almacen.borrar(p.id); } catch { /* no estaba guardado */ }
    mios = mios.filter(x => x !== p); historial = []; posicion = -1; aplicar('original');
  }

  /* ---------- Fotos ---------- */
  async function abrirFoto(f) {
    if (!f) return;
    const url = URL.createObjectURL(f);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const e = Math.min(1, motor.maximo / Math.max(img.naturalWidth, img.naturalHeight));
      const c = crear('canvas', { width: Math.round(img.naturalWidth * e), height: Math.round(img.naturalHeight * e) });
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      motor.ponerFoto(c, c.width, c.height);
      foto = { ancho: c.width, alto: c.height, nombre: f.name ? f.name.replace(/\.[^.]+$/, '') : 'foto' };
      c.width = c.height = 0;
      estado.geo = { ...GEO }; historial = []; posicion = -1; anotar();
      $('vacio').hidden = true; lienzo.hidden = false; botones(); mostrar(); refrescar();
    } catch {
      avisar(/hei[cf]/i.test(f.type + f.name) ? 'Este navegador no abre fotos HEIC. Usa Safari o conviértela a JPG.' : 'No se pudo abrir esa foto. Prueba con un JPG, PNG o WebP.');
    } finally { URL.revokeObjectURL(url); }
  }

  // Descarga directa. Compartir es aparte: en iPhone es la forma de mandar la foto a Fotos.
  function entregar(blob, nombre) {
    const a = crear('a', { href: URL.createObjectURL(blob), download: nombre }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  const puedeCompartir = !!navigator.canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] });
  $('compartir').hidden = !puedeCompartir;

  async function sacarFoto(compartir) {
    const b = $(compartir ? 'compartir' : 'guardar'); b.disabled = true;
    try {
      comparando = false; pintarActual(motor.maximo);
      const blob = await new Promise(r => lienzo.toBlob(r, 'image/jpeg', .94));
      if (!blob) throw 0;
      const nombre = limpio(foto.nombre) + '-revela.jpg';
      if (compartir) await navigator.share({ files: [new File([blob], nombre, { type: blob.type })] });
      else entregar(blob, nombre);
    } catch (e) {
      if (e?.name === 'AbortError') { b.disabled = false; refrescar(); return; }
      if (compartir && e?.name === 'NotAllowedError') avisar('Toca Compartir otra vez.'); else avisar('No se pudo guardar la foto. Cierra otras apps e inténtalo de nuevo.'); }
    b.disabled = false; refrescar();
  }

  /* ---------- Eventos ---------- */
  for (const id of ['abrir', 'abrir2']) $(id).addEventListener('click', () => $('archivoFoto').click());
  $('archivoFoto').addEventListener('change', e => { abrirFoto(e.target.files[0]); e.target.value = ''; });
  $('archivoPreset').addEventListener('change', e => { importar([...e.target.files]); e.target.value = ''; });
  $('cancelarNombre').addEventListener('click', () => $('dialogoNombre').close('no'));
  $('guardar').addEventListener('click', () => sacarFoto(false));
  $('compartir').addEventListener('click', () => sacarFoto(true));
  $('deshacer').addEventListener('click', () => ir(posicion - 1));
  $('rehacer').addEventListener('click', () => ir(posicion + 1));

  const comparar = x => { if (comparando !== x) { comparando = x; refrescar(); } };
  $('comparar').addEventListener('pointerdown', () => comparar(true));
  for (const ev of ['pointerup', 'pointercancel', 'blur']) addEventListener(ev, () => comparar(false));
  $('comparar').addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); comparar(true); } });
  $('comparar').addEventListener('keyup', () => comparar(false));
  $('comparar').addEventListener('contextmenu', e => e.preventDefault());

  addEventListener('keydown', e => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || $('dialogoNombre').open) return;
    e.preventDefault(); ir(posicion + (e.shiftKey ? 1 : -1));
  });

  let arrastre = null;
  lienzo.addEventListener('pointerdown', e => {
    if (pestana !== 'recorte') return;
    const [x, y, w, h] = medidas(estado.geo).corte;
    arrastre = { px: e.clientX, py: e.clientY, cx: x + w / 2, cy: y + h / 2, w, h }; lienzo.setPointerCapture(e.pointerId);
  });
  lienzo.addEventListener('pointermove', e => {
    if (!arrastre) return;
    const a = arrastre, lim = (c, t) => Math.min(1 - t / 2, Math.max(t / 2, c));
    estado.geo.cx = lim(a.cx - (e.clientX - a.px) / lienzo.clientWidth * a.w, a.w);
    estado.geo.cy = lim(a.cy - (e.clientY - a.py) / lienzo.clientHeight * a.h, a.h); refrescar();
  });
  for (const ev of ['pointerup', 'pointercancel']) lienzo.addEventListener(ev, () => { if (arrastre) { arrastre = null; anotar(); } });

  addEventListener('dragover', e => { e.preventDefault(); visor.classList.add('soltando'); });
  addEventListener('dragleave', e => { if (!e.relatedTarget) visor.classList.remove('soltando'); });
  addEventListener('drop', e => { e.preventDefault(); visor.classList.remove('soltando'); recibir([...e.dataTransfer.files]); });
  addEventListener('paste', e => recibir([...(e.clipboardData?.files || [])]));
  function recibir(l) {
    const p = l.filter(f => /\.(xmp|cube|json)$/i.test(f.name)), i = l.find(f => !p.includes(f));
    if (i) abrirFoto(i); if (p.length) importar(p);
  }

  lienzo.addEventListener('webglcontextlost', e => { e.preventDefault(); avisar('El dispositivo se quedó sin memoria gráfica. Recarga la página.'); });
  new ResizeObserver(refrescar).observe(visor);

  /* ---------- Inicio ---------- */
  botones(); mostrar();
  almacen.todos().then(l => {
    for (const { lutDatos, ...p } of l) { if (lutDatos) datosLut.set(p.lut, lutDatos); mios.push(p); }
    if (l.length) mostrar();
  }).catch(() => {});

  /* ---------- Actualizaciones ----------
     Compara los archivos publicados con los que se cargaron al abrir.
     Basta con subir los cambios a GitHub: no hay que cambiar un número de versión. */
  if (location.protocol.startsWith('http') && window.isSecureContext) {
    const PARTES = ['index.html', 'estilos.css', 'motor.js', 'presets.js', 'app.js'];
    const huella = async () => {
      const t = await Promise.all(PARTES.map(async f => { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw 0; return r.text(); }));
      return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t.join('\0'))))].join();
    };
    let inicial = null, pospuesta = null, ultima = 0, nueva = null;
    const revisar = async () => {
      if (Date.now() - ultima < 60000) return; ultima = Date.now();
      try {
        const h = await huella(); inicial ??= h;
        if (h !== inicial && h !== pospuesta) { nueva = h; $('novedad').hidden = false; }
      } catch { /* sin conexión: se intenta de nuevo más tarde */ }
    };
    $('actualizar').addEventListener('click', () => location.reload());
    $('luego').addEventListener('click', () => { pospuesta = nueva; $('novedad').hidden = true; });
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
    revisar(); setInterval(revisar, 15 * 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) revisar(); });
    addEventListener('online', revisar);
  }
})();
