/* Interfaz de Revela */
(function () {
  'use strict';
  // Si faltan piezas, el navegador mezcló dos versiones: se traen los archivos nuevos y se recarga una vez
  if (!window.Efectos || !window.Formatos || !window.Presets?.GRUPOS || !document.getElementById('exportar')) {
    let intentos = 0; try { intentos = Number(sessionStorage.getItem('revela-mezcla')) || 0; sessionStorage.setItem('revela-mezcla', intentos + 1); } catch { intentos = 9; }
    if (intentos < 3) Promise.all([location.href, 'index.html', 'estilos.css', 'motor.js', 'presets.js', 'formatos.js', 'efectos.js', 'app.js'].map(f => fetch(f, { cache: 'reload' }))).then(() => location.reload());
    return;
  }
  try { sessionStorage.removeItem('revela-mezcla'); } catch { /* sin permiso */ }

  const { COLORES, NEUTRO, GRUPOS, INCLUIDOS, efectivos, lutCine, tablaCurva, leerArchivo, escribirJson, almacen } = window.Presets;
  const { animar, quieto, cambiarTema, odometro, descifrar, levantar, avisar, deslizar, profundidad, colapsar } = window.Efectos;
  const $ = id => document.getElementById(id);
  const crear = (tag, props = {}, ...hijos) => { const e = Object.assign(document.createElement(tag), props); e.append(...hijos); return e; };
  const memoria = { leer(k) { try { return localStorage.getItem('revela-' + k); } catch { return null; } }, poner(k, v) { try { localStorage.setItem('revela-' + k, v); } catch { /* sin permiso */ } } };

  const lienzo = $('lienzo'), previo = $('previo'), visor = $('visor'), contenido = $('contenido');
  const GEO = { giro: 0, espejo: false, razon: 'original', cx: .5, cy: .5, zoom: 1 };
  const NOMBRES_RAZON = [['original', 'Original'], ['1', '1:1'], ['0.8', '4:5'], ['0.75', '3:4'], ['0.5625', '9:16'], ['1.7778', '16:9'], ['2.39', '2.39:1']];

  let motor, mini, foto = null, mios = [], pestana = 'presets', grupo = memoria.leer('grupo') || 'noche', colorActivo = 1, comparando = false, ocupado = false;
  let estado = { preset: 'original', fuerza: 100, v: { ...NEUTRO }, geo: { ...GEO } };
  let historial = [], posicion = -1;
  const datosLut = new Map();

  try { motor = new window.Motor(lienzo); motor.luts = new Map(); mini = new window.Motor(crear('canvas')); mini.luts = new Map(); }
  catch (e) { $('vacio').replaceChildren(crear('p', { textContent: e.message })); return; }

  /* ---------- Tema ---------- */
  const ponerTema = t => { document.documentElement.dataset.tema = t; document.querySelector('meta[name=theme-color]').content = t === 'claro' ? '#e4e8e5' : '#0b1211'; };
  ponerTema(memoria.leer('tema') || 'oscuro');
  $('tema').addEventListener('click', () => cambiarTema($('tema'), () => { const t = document.documentElement.dataset.tema === 'claro' ? 'oscuro' : 'claro'; ponerTema(t); memoria.poner('tema', t); }));

  /* ---------- Presets y LUT ---------- */
  const todos = () => [...INCLUIDOS, ...mios];
  const buscar = id => todos().find(p => p.id === id) || INCLUIDOS[0];
  const delGrupo = g => g === 'mios' ? mios : INCLUIDOS.filter(p => p.grupo === g);

  function lutDe(p, m) {
    if (!p.lut) return null;
    if (!datosLut.has(p.lut)) datosLut.set(p.lut, lutCine(p.lut === 'dia-noche'));
    if (!m.luts.has(p.lut)) m.luts.set(p.lut, m.subirLut(datosLut.get(p.lut)));
    return m.luts.get(p.lut);
  }

  /* ---------- Geometría y dibujo ---------- */
  function medidas(g) {
    const vert = g.giro % 2, W = vert ? foto.alto : foto.ancho, H = vert ? foto.ancho : foto.alto;
    const r = g.razon === 'original' ? W / H : Number(g.razon);
    const w = Math.min(1, r * H / W) / g.zoom, h = Math.min(1, W / r / H) / g.zoom;
    const x = Math.min(1 - w, Math.max(0, g.cx - w / 2)), y = Math.min(1 - h, Math.max(0, g.cy - h / 2));
    return { corte: [x, y, w, h], ancho: w * W, alto: h * H, giro: g.giro, espejo: g.espejo };
  }
  function pintar(m, ladoMax, p, v, f, geo) {
    const q = medidas(geo), e = Math.min(1, ladoMax / Math.max(q.ancho, q.alto));
    m.dibujar(Math.max(1, Math.round(q.ancho * e)), Math.max(1, Math.round(q.alto * e)), efectivos(v, p, f), q, tablaCurva(p.curva, f), lutDe(p, m), f);
  }
  function pintarActual(lado) {
    if (comparando) pintar(motor, lado, INCLUIDOS[0], NEUTRO, 1, estado.geo);
    else pintar(motor, lado, buscar(estado.preset), estado.v, estado.fuerza / 100, estado.geo);
  }
  function vista() {
    const m = medidas(estado.geo), W = visor.clientWidth - 8, H = visor.clientHeight - 8, e = Math.min(W / m.ancho, H / m.alto);
    $('marco').style.width = Math.round(m.ancho * e) + 'px'; $('marco').style.height = Math.round(m.alto * e) + 'px';
    pintarActual(Math.min(1800, Math.max(m.ancho, m.alto) * e * Math.min(2, devicePixelRatio || 1)));
  }
  let pendiente = false;
  function refrescar() {
    if (!foto || pendiente || ocupado) return;
    pendiente = true; requestAnimationFrame(() => { pendiente = false; if (foto && !ocupado) vista(); });
  }

  // El look nuevo entra barriendo la foto
  let barrido;
  function barrer(nombre) {
    if (!foto) return;
    previo.width = lienzo.width; previo.height = lienzo.height; previo.getContext('2d').drawImage(lienzo, 0, 0);
    previo.style.visibility = 'visible'; barrido?.cancel(); vista();
    barrido = previo.animate({ clipPath: ['inset(0 0 0 0)', 'inset(0 0 0 100%)'] }, { duration: quieto.matches ? 1 : 620, easing: 'cubic-bezier(.6,0,.2,1)' });
    barrido.onfinish = () => { previo.style.visibility = 'hidden'; previo.width = previo.height = 1; };
    const r = $('rotulo'); r.getAnimations().forEach(a => a.cancel()); descifrar(r, nombre);
    r.animate([{ opacity: 1 }, { opacity: 1, offset: .75 }, { opacity: 0 }], { duration: 1700 });
  }

  /* ---------- Miniaturas ---------- */
  const minis = new Map();
  let turno = 0;
  async function hacerMinis(lista = todos()) {
    if (!foto) return;
    const t = ++turno, g = { ...estado.geo, razon: '1', zoom: 1, cx: .5, cy: .5 };
    lista = [...lista].sort((a, b) => (b.grupo === grupo) - (a.grupo === grupo));
    for (let i = 0; i < lista.length; i++) {
      if (t !== turno || !foto) return;
      const p = lista[i], c = minis.get(p.id) || crear('canvas', { width: 184, height: 184 });
      pintar(mini, 184, p, p.v, 1, g); c.getContext('2d').drawImage(mini.lienzo, 0, 0, 184, 184); minis.set(p.id, c);
      contenido.querySelectorAll(`canvas[data-mini="${CSS.escape(p.id)}"]`).forEach(copiarMini);
      if (i % 4 === 3) await new Promise(r => requestAnimationFrame(r));
    }
  }
  function copiarMini(c) { const o = minis.get(c.dataset.mini); if (o) c.getContext('2d').drawImage(o, 0, 0, c.width, c.height); }
  function miniatura(id, lado = 184) { const c = crear('canvas', { width: lado, height: lado }); c.dataset.mini = id; copiarMini(c); return c; }

  /* ---------- Historial ---------- */
  function anotar() {
    const s = JSON.stringify(estado); if (historial[posicion] === s) return;
    historial = historial.slice(0, posicion + 1); historial.push(s); if (historial.length > 80) historial.shift();
    posicion = historial.length - 1; botones();
  }
  function ir(n) { if (n < 0 || n >= historial.length) return; posicion = n; estado = JSON.parse(historial[n]); botones(); mostrar(); refrescar(); }
  function botones() {
    $('deshacer').disabled = posicion <= 0; $('rehacer').disabled = posicion >= historial.length - 1;
    $('guardar').disabled = $('comparar').disabled = !foto;
  }

  /* ---------- Controles ---------- */
  const ARCO = 'linear-gradient(90deg,#f33,#fc3,#3d3,#3dd,#36f,#d3d,#f33)';
  const FRIO = 'linear-gradient(90deg,#4d8fe0,#7d8a86,#f0a040)', VERDE = 'linear-gradient(90deg,#4bb866,#7d8a86,#c558b8)';

  function deslizador({ k, t, min = -100, max = 100, paso = 1, pista, leer, poner, base }) {
    leer ??= () => estado.v[k]; poner ??= x => (estado.v[k] = x); base ??= NEUTRO[k];
    const id = 'a-' + k, decimales = paso < 1 ? 1 : 0;
    const i = crear('input', { type: 'range', id, min, max, step: paso }), o = odometro();
    const caja = crear('div', { className: 'ajuste' }, crear('label', { htmlFor: id, textContent: t }), o, i);
    if (pista) i.style.setProperty('--pista', pista);
    const ver = () => { const x = leer(), s = Math.abs(x).toFixed(decimales); o.ver((x < 0 && Number(s) ? '\u2212' : min < 0 && x > 0 ? '+' : '') + s); caja.classList.toggle('cambiado', Math.abs(x - base) > 1e-6); };
    i.value = leer(); ver();
    i.addEventListener('input', () => { poner(Number(i.value)); ver(); refrescar(); });
    i.addEventListener('change', anotar);
    i.addEventListener('dblclick', () => { poner(base); i.value = base; ver(); refrescar(); anotar(); });
    return caja;
  }
  const titulo = t => crear('h2', { className: 'titulo', textContent: t });
  const boton = (t, f, clase = '') => { const b = crear('button', { type: 'button', textContent: t, className: clase }); if (f) b.addEventListener('click', f); return b; };
  const fila = (...h) => crear('div', { className: 'fila' }, ...h);
  const ICONO = { asa: '<svg viewBox="0 0 24 24"><path d="M5 9h14M5 15h14"/></svg>', mas: '<svg viewBox="0 0 24 24"><path d="M6 12h.01M12 12h.01M18 12h.01"/></svg>' };

  function barraGrupos() {
    const z = crear('div', { className: 'grupos' });
    for (const [g, t] of [...GRUPOS, ['mios', 'Míos']]) {
      const l = delGrupo(g), ab = crear('span', { className: 'abanico' });
      l.slice(0, 4).forEach((p, i) => { const c = miniatura(p.id, 72); c.style.setProperty('--n', i); ab.append(c); });
      if (!l.length) ab.append(crear('span', { className: 'hueco', textContent: '+' }));
      const b = crear('button', { type: 'button', className: 'grupo' }, ab, t); b.setAttribute('aria-pressed', g === grupo);
      b.addEventListener('click', () => {
        if (g === grupo) return; grupo = g; memoria.poner('grupo', g);
        for (const x of z.children) x.setAttribute('aria-pressed', x === b); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
        const zona = contenido.querySelector('.zona'); zona.replaceChildren(...zonaGrupo()); alMontar(true);
      });
      z.append(b);
    }
    return z;
  }

  let carrusel = null;
  function zonaGrupo() {
    carrusel = null;
    if (grupo === 'mios') return listaMios();
    const tira = crear('div', { className: 'carrusel' });
    for (const p of [INCLUIDOS[0], ...delGrupo(grupo)]) {
      const b = crear('button', { type: 'button', className: 'preset' }, miniatura(p.id), crear('span', { textContent: p.nombre }));
      b.dataset.id = p.id; b.setAttribute('aria-pressed', p.id === estado.preset);
      b.addEventListener('click', () => aplicar(p.id)); tira.append(b);
    }
    return [tira];
  }
  function alMontar(entrada) {
    const tira = contenido.querySelector('.carrusel'); if (!tira) return;
    carrusel = profundidad(tira);
    const i = [...tira.children].findIndex(b => b.dataset.id === estado.preset);
    carrusel.ir(i > 0 ? i : Math.min(2, tira.children.length - 1), false);
    if (entrada) [...tira.children].forEach((b, i) => animar(b.firstChild, [{ opacity: 0, translate: '40px 0' }, { opacity: 1, translate: '0 0' }], { duration: 420, delay: Math.min(i, 6) * 35, fill: 'backwards' }));
  }

  function listaMios() {
    if (!mios.length) return [crear('p', { className: 'nota', textContent: 'Aquí aparecen los presets que importes o guardes.' })];
    const lista = crear('ul', { className: 'lista' });
    for (const p of mios) {
      const asa = crear('button', { type: 'button', className: 'asa icono', innerHTML: ICONO.asa }); asa.setAttribute('aria-label', `Mover ${p.nombre}. Usa las flechas arriba y abajo`);
      asa.addEventListener('keydown', e => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key], i = mios.indexOf(p); if (d && mios[i + d]) { e.preventDefault(); ordenar(i, i + d); contenido.querySelectorAll('.asa')[i + d]?.focus(); } });
      const uso = crear('button', { type: 'button', className: 'usar' }, miniatura(p.id, 88), crear('span', { textContent: p.nombre })); uso.setAttribute('aria-pressed', p.id === estado.preset); uso.dataset.id = p.id;
      uso.addEventListener('click', () => aplicar(p.id));
      const mas = crear('button', { type: 'button', className: 'mas icono', innerHTML: ICONO.mas }); mas.setAttribute('aria-label', 'Opciones de ' + p.nombre);
      const frente = crear('div', { className: 'frente' }, asa, uso, mas);
      const li = crear('li', {}, crear('div', { className: 'detras' }, boton('Exportar', () => { li.abrir(false); exportarPreset(p); }), boton('Borrar', () => borrarPreset(p, li), 'borrar')), frente);
      mas.addEventListener('click', () => li.abrir(!li.classList.contains('abierta')));
      lista.append(li); deslizar(li, frente, 176);
    }
    levantar(lista, '.asa', ordenar);
    return [lista];
  }
  function guardarOrden() { memoria.poner('orden', JSON.stringify(mios.map(p => p.id))); }
  function ordenar(de, a) { mios.splice(a, 0, ...mios.splice(de, 1)); guardarOrden(); contenido.querySelector('.zona')?.replaceChildren(...zonaGrupo()); }

  const VISTAS = {
    presets() {
      const r = [barraGrupos(), crear('div', { className: 'zona' }, ...zonaGrupo())];
      if (estado.preset !== 'original') r.push(deslizador({ k: 'fuerza', t: 'Intensidad del preset', min: 0, leer: () => estado.fuerza, poner: x => (estado.fuerza = x), base: 100 }));
      r.push(fila(boton('Importar presets', () => $('archivoPreset').click()), boton('Guardar como preset', guardarPreset)),
        crear('p', { className: 'nota', textContent: 'Importa .xmp de Lightroom, LUT .cube o .json de Revela.' }));
      return r;
    },
    luz: () => [
      deslizador({ k: 'exposicion', t: 'Exposición', min: -4, max: 4, paso: .1 }),
      ...[['contraste', 'Contraste'], ['luces', 'Altas luces'], ['sombras', 'Sombras'], ['blancos', 'Blancos'], ['negros', 'Negros'], ['claridad', 'Claridad']].map(([k, t]) => deslizador({ k, t })),
      deslizador({ k: 'nitidez', t: 'Nitidez', min: 0 })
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
        deslizador({ k: 'intensidad', t: 'Intensidad' }), deslizador({ k: 'saturacion', t: 'Saturación' }), deslizador({ k: 'densidad', t: 'Densidad de película', min: 0 }),
        titulo('Color por color: ' + COLORES[n].toLowerCase()), tonos,
        deslizador({ k: 'tono' + n, t: 'Tono' }), deslizador({ k: 'sat' + n, t: 'Saturación' }), deslizador({ k: 'lum' + n, t: 'Luminancia' }),
        ...[['gs', 'Color en las sombras'], ['gm', 'Color en los medios'], ['gl', 'Color en las luces']].flatMap(([k, t]) => [
          titulo(t), deslizador({ k: k + 'Tono', t: 'Tono', min: 0, max: 360, pista: ARCO }), deslizador({ k: k + 'Sat', t: 'Cantidad', min: 0 })])
      ];
    },
    efectos: () => [
      titulo('Resplandor de película'),
      deslizador({ k: 'halo', t: 'Cantidad', min: 0 }), deslizador({ k: 'haloTam', t: 'Tamaño', min: 0 }),
      deslizador({ k: 'haloTono', t: 'Color del resplandor', min: 0, max: 360, pista: ARCO }), deslizador({ k: 'umbral', t: 'Desde qué brillo aparece', min: 20 }),
      titulo('Lente de cine'),
      deslizador({ k: 'difusion', t: 'Niebla', min: 0 }), deslizador({ k: 'destello', t: 'Destello anamórfico', min: 0 }),
      deslizador({ k: 'destelloTono', t: 'Color del destello', min: 0, max: 360, pista: ARCO }), deslizador({ k: 'aberracion', t: 'Aberración de color', min: 0 }),
      titulo('Desenfoque'),
      deslizador({ k: 'suavidad', t: 'Suavidad', min: 0 }), deslizador({ k: 'movimiento', t: 'Movimiento', min: 0 }), deslizador({ k: 'angulo', t: 'Ángulo del movimiento', min: -90, max: 90 }),
      titulo('Película'),
      deslizador({ k: 'grano', t: 'Grano', min: 0 }), deslizador({ k: 'granoTam', t: 'Tamaño del grano', min: 0 }),
      deslizador({ k: 'lavado', t: 'Negros lavados', min: 0 }), deslizador({ k: 'vineta', t: 'Viñeta' })
    ],
    recorte() {
      const o = crear('div', { className: 'opciones' }), g = estado.geo;
      const cambiar = c => { Object.assign(estado.geo, c); anotar(); mostrar(); refrescar(); if ('giro' in c || 'espejo' in c) hacerMinis(); };
      for (const [r, t] of NOMBRES_RAZON) { const b = boton(t, () => cambiar({ razon: r, cx: .5, cy: .5 })); b.setAttribute('aria-pressed', g.razon === r); o.append(b); }
      return [o,
        deslizador({ k: 'zoom', t: 'Acercar', min: 1, max: 4, paso: .1, leer: () => g.zoom, poner: x => (g.zoom = x), base: 1 }),
        fila(boton('Girar', () => cambiar({ giro: (g.giro + 1) % 4, cx: .5, cy: .5 })), boton('Reflejar', () => cambiar({ espejo: !g.espejo })), boton('Restablecer', () => cambiar({ ...GEO }))),
        crear('p', { className: 'nota', textContent: 'Arrastra la foto para elegir qué parte se ve.' })];
    }
  };
  const PESTANAS = [['presets', 'Presets'], ['luz', 'Luz'], ['color', 'Color'], ['efectos', 'Efectos'], ['recorte', 'Recorte']];

  function mostrar() {
    const misma = contenido.dataset.vista === pestana, arriba = misma ? contenido.scrollTop : 0;
    contenido.replaceChildren(...VISTAS[pestana]()); contenido.dataset.vista = pestana; contenido.scrollTop = arriba;
    [...$('pestanas').querySelectorAll('button')].forEach((b, i) => { const s = b.dataset.p === pestana; b.setAttribute('aria-selected', s); b.tabIndex = s ? 0 : -1; if (s) $('pestanas').style.setProperty('--activa', i); });
    lienzo.classList.toggle('recortando', pestana === 'recorte');
    if (pestana === 'presets') alMontar(!misma);
    if (!misma) animar(contenido, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
  }
  for (const [p, t] of PESTANAS) { const b = boton(t, () => { if (pestana !== p) { pestana = p; mostrar(); } }); b.dataset.p = p; b.setAttribute('role', 'tab'); $('pestanas').append(b); }
  $('pestanas').addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
    const i = (PESTANAS.findIndex(x => x[0] === pestana) + d + PESTANAS.length) % PESTANAS.length;
    pestana = PESTANAS[i][0]; mostrar(); $('pestanas').children[i].focus();
  });

  /* ---------- Acciones de presets ---------- */
  function aplicar(id) {
    const p = buscar(id), antes = estado.preset; estado.preset = p.id; estado.fuerza = 100; estado.v = { ...p.v }; anotar();
    if (foto) barrer(p.nombre);
    // Se actualiza en el sitio para no cortar el movimiento del carrusel
    const lista = [...contenido.querySelectorAll('[data-id]')], i = lista.findIndex(b => b.dataset.id === p.id);
    if (pestana !== 'presets' || i < 0 || (antes === 'original') !== (id === 'original')) mostrar();
    else { lista.forEach(b => b.setAttribute('aria-pressed', b.dataset.id === p.id)); const s = $('a-fuerza')?.closest('.ajuste'); s?.replaceWith(VISTAS.presets().find(e => e.querySelector?.('#a-fuerza'))); }
    carrusel?.ir(INCLUIDOS.includes(p) ? [INCLUIDOS[0], ...delGrupo(grupo)].indexOf(p) : 0);
  }

  async function agregar(p, lutDatos) {
    p.id = 'mio-' + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random());
    if (lutDatos) { p.lut = p.id; datosLut.set(p.lut, lutDatos); }
    mios.push(p); guardarOrden();
    try { await almacen.poner({ ...p, lutDatos: lutDatos || null }); }
    catch { avisar('Este navegador no permitió guardar el preset. Expórtalo para no perderlo.'); }
    return p;
  }

  async function importar(archivos) {
    const nuevos = [];
    for (const f of archivos) {
      try { const { lutDatos, ...p } = await leerArchivo(f); p.nombre = p.nombre.slice(0, 40); p.lut = null; nuevos.push(await agregar(p, lutDatos)); }
      catch (e) { avisar(`No se pudo importar ${f.name}: ${e instanceof SyntaxError ? 'el archivo está dañado' : e.message}.`); }
    }
    if (!nuevos.length) return;
    hacerMinis(nuevos); pestana = 'presets'; grupo = 'mios'; mostrar(); aplicar(nuevos.at(-1).id);
    avisar(nuevos.length === 1 ? `"${nuevos[0].nombre}" quedó en Míos.` : `${nuevos.length} presets quedaron en Míos.`);
  }

  function guardarPreset() {
    const d = $('dialogoNombre'); $('nombrePreset').value = ''; d.returnValue = 'no'; d.showModal();
    d.onclose = async () => {
      const nombre = $('nombrePreset').value.trim(); if (d.returnValue !== 'si' || !nombre) return;
      const base = buscar(estado.preset), f = estado.fuerza / 100;
      const p = { nombre, v: efectivos(estado.v, base, f), curva: null, lut: null };
      if (base.curva) p.curva = f === 1 ? base.curva : aPuntos(tablaCurva(base.curva, f));
      let datos = null; if (base.lut) { lutDe(base, motor); datos = mezclarLut(datosLut.get(base.lut), f); }
      const n = await agregar(p, datos); hacerMinis([n]); grupo = 'mios'; pestana = 'presets'; mostrar(); aplicar(n.id); avisar(`"${nombre}" quedó en Míos.`);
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
  async function borrarPreset(p, li) {
    const i = mios.indexOf(p); if (i < 0) return;
    mios.splice(i, 1); guardarOrden(); almacen.borrar(p.id).catch(() => {});
    await colapsar(li);
    if (estado.preset === p.id) aplicar('original'); else if (!mios.length) mostrar();
    avisar(`"${p.nombre}" se borró.`, { accion: 'Deshacer', dura: 8000, alTocar: () => {
      mios.splice(i, 0, p); guardarOrden(); almacen.poner({ ...p, lutDatos: p.lut ? datosLut.get(p.lut) : null }).catch(() => {}); if (pestana === 'presets') mostrar();
    } });
  }

  /* ---------- Abrir fotos ---------- */
  async function abrirFoto(f) {
    if (!f) return;
    let espera; const alEsperar = () => { espera = avisar('Abriendo el formato. La primera vez tarda un poco más.', { fijo: true }); };
    try {
      const r = await window.Formatos.abrir(f, alEsperar);
      const a = Math.min(1, motor.maximo / Math.max(r.ancho, r.alto)), c = crear('canvas', { width: Math.round(r.ancho * a), height: Math.round(r.alto * a) }), g = c.getContext('2d');
      g.imageSmoothingQuality = 'high'; g.drawImage(r.fuente, 0, 0, c.width, c.height);
      motor.liberar(); motor.ponerFoto(c, c.width, c.height);
      const b = 420 / Math.max(c.width, c.height), d = crear('canvas', { width: Math.max(1, Math.round(c.width * b)), height: Math.max(1, Math.round(c.height * b)) }), h = d.getContext('2d');
      h.imageSmoothingQuality = 'high'; h.drawImage(c, 0, 0, d.width, d.height); mini.ponerFoto(d, d.width, d.height);
      foto = { ancho: c.width, alto: c.height, nombre: f.name ? f.name.replace(/\.[^.]+$/, '') : 'foto' }; c.width = c.height = 0;
      estado.geo = { ...GEO }; historial = []; posicion = -1; anotar();
      $('vacio').hidden = true; $('marco').hidden = false; botones(); mostrar(); vista(); hacerMinis();
      animar($('marco'), [{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 520 });
    } catch { avisar(navigator.onLine ? 'No se pudo abrir esa foto. Puede estar dañada o no ser una imagen.' : 'Ese formato necesita internet la primera vez.'); }
    espera?.cerrar();
  }

  function entregar(blob, nombre) {
    const a = crear('a', { href: URL.createObjectURL(blob), download: nombre }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  /* ---------- Exportar ----------
     Cada red achica y vuelve a comprimir lo que no viene en su medida.
     Aquí la foto sale ya en esa medida, reducida con cuidado y con nitidez para pantalla. */
  const DESTINOS = {
    maxima: { t: 'Máxima', forma: .8, consejo: 'Para imprimir, guardar o mandar como documento.' },
    instagram: { t: 'Instagram', forma: .75, ancho: 1080, min: .75, max: 1.91, consejo: 'Activa también la subida en alta calidad en los ajustes de Instagram.' },
    historia: { t: 'Historias y TikTok', forma: .5625, ancho: 1080, min: .5625, max: .5625, consejo: 'También para Reels y estados de WhatsApp.' },
    facebook: { t: 'Facebook', forma: 1, lado: 2048, consejo: 'Sale con 2048 px en el lado más largo.' },
    x: { t: 'X', forma: 1.4, lado: 4096, peso: 4.9e6, consejo: 'Pesa menos de 5 MB para que X la comprima lo menos posible.' }
  };
  let destino = DESTINOS[memoria.leer('destino')] ? memoria.leer('destino') : 'maxima', tipo = memoria.leer('tipo') === 'png' ? 'png' : 'jpeg';
  const medida = odometro('grande'); $('medida').append(medida);

  function planear() {
    const d = DESTINOS[destino], m = medidas(estado.geo), r0 = m.ancho / m.alto, r = Math.min(d.max || 99, Math.max(d.min || 0, r0));
    const encaja = Math.abs(r - r0) / r0 > .012;
    let w, h;
    if (d.ancho) { w = destino === 'historia' ? 1080 : Math.min(1080, Math.round(encaja && r > r0 ? m.alto * r : m.ancho)); h = Math.round(w / r); }
    else { const e = Math.min(1, (d.lado || motor.maximo) / Math.max(m.ancho, m.alto)); w = Math.round(m.ancho * e); h = Math.round(m.alto * e); }
    return { d, w, h, r0, encaja };
  }
  function verPlan() {
    if (!foto) return; const { d, w, h, encaja } = planear();
    medida.ver(`${w} × ${h}`); $('medida').setAttribute('aria-label', `${w} por ${h} píxeles`);
    $('consejo').textContent = (encaja ? 'La foto va completa sobre un fondo difuminado. Para llenar el cuadro, usa Recorte. ' : '') + d.consejo;
    for (const b of $('destinos').children) b.setAttribute('aria-checked', b.dataset.d === destino);
    for (const b of $('tipos').children) b.setAttribute('aria-checked', b.dataset.t === tipo);
  }
  for (const [k, d] of Object.entries(DESTINOS)) {
    const s = crear('span', { className: 'forma' }); s.style.aspectRatio = d.forma;
    const b = crear('button', { type: 'button' }, crear('span', { className: 'caja' }, s), d.t); b.dataset.d = k; b.setAttribute('role', 'radio');
    b.addEventListener('click', () => { destino = k; memoria.poner('destino', k); verPlan(); }); $('destinos').append(b);
  }
  for (const [k, t] of [['jpeg', 'JPG'], ['png', 'PNG sin pérdida']]) { const b = boton(t, () => { tipo = k; memoria.poner('tipo', k); verPlan(); }); b.dataset.t = k; b.setAttribute('role', 'radio'); $('tipos').append(b); }

  // Reduce por mitades para conservar el detalle
  function reducir(o, w, h) {
    let a = o;
    while (a.width > w * 2 && a.height > h * 2) { const c = crear('canvas', { width: Math.ceil(a.width / 2), height: Math.ceil(a.height / 2) }), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(a, 0, 0, c.width, c.height); a = c; }
    const c = crear('canvas', { width: w, height: h }), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(a, 0, 0, w, h); return c;
  }
  function afinar(c, fuerza) {
    const g = c.getContext('2d'), { width: w, height: h } = c, im = g.getImageData(0, 0, w, h), d = im.data, o = new Uint8ClampedArray(d), f = w * 4;
    for (let y = 1; y < h - 1; y++) for (let i = y * f + 4, fin = (y + 1) * f - 4; i < fin; i += 4) {
      const l = k => o[k] * .3 + o[k + 1] * .59 + o[k + 2] * .11, x = Math.max(-14, Math.min(14, (l(i) - (l(i - 4) + l(i + 4) + l(i - f) + l(i + f)) / 4) * fuerza));
      d[i] = o[i] + x; d[i + 1] = o[i + 1] + x; d[i + 2] = o[i + 2] + x;
    }
    g.putImageData(im, 0, 0);
  }
  const aBlob = (c, q) => new Promise((si, no) => c.toBlob(b => b ? si(b) : no(new Error('memoria')), 'image/' + tipo, q));

  async function producir() {
    const { d, w, h, r0, encaja } = planear(), m = medidas(estado.geo), lleno = Math.max(m.ancho, m.alto);
    ocupado = true; comparando = false;
    try {
      pintarActual(lleno);
      if (motor.gl.isContextLost()) throw new Error('memoria');
      let c = lienzo;
      if (encaja) {
        const fw = r0 > w / h ? w : Math.round(h * r0), fh = r0 > w / h ? Math.round(w / r0) : h, f = reducir(lienzo, fw, fh); if (lienzo.width > fw * 1.1) afinar(f, .35);
        c = crear('canvas', { width: w, height: h }); const g = c.getContext('2d'), e = Math.max(w / fw, h / fh) * 1.15;
        let b = reducir(lienzo, 24, Math.max(2, Math.round(24 / r0)));
        for (const k of [4, 16]) b = reducir(b, 24 * k, Math.max(2, Math.round(24 * k / r0)));
        g.imageSmoothingQuality = 'high'; g.drawImage(b, (w - fw * e) / 2, (h - fh * e) / 2, fw * e, fh * e); g.fillStyle = 'rgb(0 0 0 / .45)'; g.fillRect(0, 0, w, h);
        g.drawImage(f, Math.round((w - fw) / 2), Math.round((h - fh) / 2));
      } else if (w < lienzo.width * .98) { c = reducir(lienzo, w, h); afinar(c, .35); }
      let q = d.ancho || d.lado ? .95 : .97, b = await aBlob(c, q);
      // En X, si se pasa del peso, primero baja la calidad y luego el tamaño
      while (d.peso && b.size > d.peso) { if (tipo === 'jpeg' && q > .86) q -= .03; else c = reducir(c, Math.round(c.width * .85), Math.round(c.height * .85)); b = await aBlob(c, q); }
      return new File([b], `${limpio(foto.nombre)}-${destino === 'maxima' ? 'revela' : destino}.${tipo === 'png' ? 'png' : 'jpg'}`, { type: b.type });
    } finally { ocupado = false; motor.liberar(); vista(); }
  }

  async function sacar(compartir) {
    const b = $('descargar'); if (b.disabled) return; b.disabled = $('compartir').disabled = true; b.classList.add('trabajando');
    await new Promise(r => setTimeout(r, 60));
    try {
      const f = await producir();
      if (compartir) await navigator.share({ files: [f] }); else entregar(f, f.name);
      b.classList.remove('trabajando'); b.classList.add('hecho'); await new Promise(r => setTimeout(r, 1100)); $('exportar').close();
      if (!compartir) avisar(`Lista: ${f.name}, ${(f.size / 1e6).toFixed(1).replace('.', ',')} MB.`);
    } catch (e) {
      if (e?.name === 'NotAllowedError') avisar('Toca Compartir otra vez.'); else if (e?.name !== 'AbortError') avisar('No se pudo exportar la foto. Cierra otras apps o elige un tamaño menor.');
    }
    b.classList.remove('hecho', 'trabajando'); b.disabled = $('compartir').disabled = false;
  }

  /* ---------- Eventos ---------- */
  for (const id of ['abrir', 'abrir2']) $(id).addEventListener('click', () => $('archivoFoto').click());
  $('archivoFoto').addEventListener('change', e => { abrirFoto(e.target.files[0]); e.target.value = ''; });
  $('archivoPreset').addEventListener('change', e => { importar([...e.target.files]); e.target.value = ''; });
  $('cancelarNombre').addEventListener('click', () => $('dialogoNombre').close('no'));
  $('guardar').addEventListener('click', () => { verPlan(); $('exportar').showModal(); });
  $('cerrarExportar').addEventListener('click', () => $('exportar').close());
  $('exportar').addEventListener('click', e => { if (e.target === $('exportar')) $('exportar').close(); });
  $('descargar').addEventListener('click', () => sacar(false)); $('compartir').addEventListener('click', () => sacar(true));
  $('compartir').hidden = !navigator.canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] });
  $('deshacer').addEventListener('click', () => ir(posicion - 1)); $('rehacer').addEventListener('click', () => ir(posicion + 1));

  const comparar = x => { if (comparando !== x) { comparando = x; refrescar(); } };
  $('comparar').addEventListener('pointerdown', () => comparar(true));
  for (const ev of ['pointerup', 'pointercancel', 'blur']) addEventListener(ev, () => comparar(false));
  $('comparar').addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); comparar(true); } });
  $('comparar').addEventListener('keyup', () => comparar(false)); $('comparar').addEventListener('contextmenu', e => e.preventDefault());

  addEventListener('keydown', e => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || document.querySelector('dialog[open]')) return;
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
    estado.geo.cx = lim(a.cx - (e.clientX - a.px) / lienzo.clientWidth * a.w, a.w); estado.geo.cy = lim(a.cy - (e.clientY - a.py) / lienzo.clientHeight * a.h, a.h); refrescar();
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

  lienzo.addEventListener('webglcontextlost', e => { e.preventDefault(); avisar('El dispositivo se quedó sin memoria gráfica.', { fijo: true, accion: 'Recargar', alTocar: () => location.reload() }); });
  new ResizeObserver(refrescar).observe(visor);

  /* ---------- Inicio ---------- */
  // La página de inicio puede abrir la app con un look elegido: app/?look=vapor
  const pedido = INCLUIDOS.find(p => p.grupo && p.id === new URLSearchParams(location.search).get('look'));
  if (pedido) { grupo = pedido.grupo; estado.preset = pedido.id; estado.v = { ...pedido.v }; }
  botones(); mostrar();
  almacen.todos().then(l => {
    let orden = []; try { orden = JSON.parse(memoria.leer('orden')) || []; } catch { /* sin orden guardado */ }
    const pos = p => { const i = orden.indexOf(p.id); return i < 0 ? 1e6 : i; };
    for (const { lutDatos, ...p } of l.sort((a, b) => pos(a) - pos(b))) { if (lutDatos) datosLut.set(p.lut, lutDatos); p.v = { ...NEUTRO, ...p.v }; mios.push(p); }
    if (l.length) { mostrar(); hacerMinis(mios); }
  }).catch(() => {});

  /* ---------- Actualizaciones ----------
     Compara los archivos publicados con los que se cargaron al abrir.
     Basta con subir los cambios a GitHub: no hay que cambiar un número de versión. */
  if (location.protocol.startsWith('http') && window.isSecureContext) {
    const PARTES = ['index.html', 'estilos.css', 'motor.js', 'presets.js', 'formatos.js', 'efectos.js', 'app.js'];
    const huella = async () => {
      const t = await Promise.all(PARTES.map(async f => { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw 0; return r.text(); }));
      return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t.join('\0'))))].join();
    };
    let inicial = null, avisada = null, ultima = 0;
    const revisar = async () => {
      if (Date.now() - ultima < 60000) return; ultima = Date.now();
      try {
        const h = await huella(); inicial ??= h;
        if (h !== inicial && h !== avisada) { avisada = h; avisar('Hay una versión nueva. Exporta tu foto antes de actualizar.', { fijo: true, accion: [['Después'], ['Actualizar', () => location.reload()]] }); }
      } catch { /* sin conexión: se intenta de nuevo más tarde */ }
    };
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
    revisar(); setInterval(revisar, 15 * 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) revisar(); });
    addEventListener('online', revisar);
  }
})();
