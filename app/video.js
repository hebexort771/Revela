/* Núcleo del editor de video de Revela: abrir medios, calcular tiempos, componer cuadros y exportar.
   No toca la interfaz: linea.js y app.js lo usan. */
(function () {
  'use strict';
  const BASE = new URL('vendor/', location.protocol === 'file:' ? 'https://hebexort771.github.io/Revela/app/' : document.baseURI);
  const VIDEO = /\.(mp4|m4v|mov|qt|webm|mkv|avi|divx|wmv|asf|flv|f4v|mpe?g|mpv|m2v|vob|ts|mts|m2ts|3gp|3g2|ogv|ogm|mxf|rm|rmvb|dv|mjpe?g|y4m|nut|amv|wtv)$/i;
  const AUDIO = /\.(mp3|m4a|aac|wav|flac|ogg|oga|opus|wma|aiff?|amr|caf|weba)$/i;
  const crear = (t, p) => Object.assign(document.createElement(t), p);
  const lim = (x, a, b) => Math.min(b, Math.max(a, x));
  const suave = t => t * t * (3 - 2 * t);
  let mb;
  const libreria = () => mb ??= import(new URL('mediabunny.mjs', BASE)).catch(e => { mb = null; throw e; });
  const id = () => Math.random().toString(36).slice(2, 9);

  const esVideo = f => /^video\//.test(f.type) || VIDEO.test(f.name || '');
  const esAudio = f => /^audio\//.test(f.type) || AUDIO.test(f.name || '');

  /* ---------- Medios ---------- */

  function elemento(url) {
    const v = crear('video', { src: url, preload: 'auto', playsInline: true, muted: false }); v.setAttribute('playsinline', ''); v.preservesPitch = false; v.webkitPreservesPitch = false; return v;
  }
  function esperar(e, bien, mal = 'error', ms = 15000) {
    return new Promise((si, no) => {
      const fin = (f, x) => { clearTimeout(r); e.removeEventListener(bien, a); e.removeEventListener(mal, b); f(x); };
      const a = () => fin(si), b = () => fin(no, new Error('no se puede leer')), r = setTimeout(() => fin(no, new Error('tardó demasiado')), ms);
      e.addEventListener(bien, a); e.addEventListener(mal, b);
    });
  }
  async function irA(v, t) { if (Math.abs(v.currentTime - t) < 1e-3 && v.readyState >= 2 && !v.seeking) return; const p = esperar(v, 'seeked'); v.currentTime = t; await p; }

  // Comprueba que el navegador lo reproduzca de verdad, con imagen
  async function probar(archivo) {
    const url = URL.createObjectURL(archivo), v = elemento(url); v.muted = true;
    try {
      const p = esperar(v, 'loadeddata', 'error', 12000); v.load(); await p;
      if (!v.videoWidth) throw new Error('sin imagen');
      if (!Number.isFinite(v.duration)) { const q = esperar(v, 'durationchange'); v.currentTime = 1e7; await q; await irA(v, 0); }
      if (!(v.duration > 0)) throw new Error('sin duración');
      return { url, archivo, ancho: v.videoWidth, alto: v.videoHeight, dura: v.duration, v };
    } catch (e) { URL.revokeObjectURL(url); throw e; }
  }

  // Cambia la envoltura (por ejemplo MKV a MP4) sin perder calidad, o recodifica con el equipo
  async function reenvolver(archivo, avance) {
    const m = await libreria(), input = new m.Input({ source: new m.BlobSource(archivo), formats: m.ALL_FORMATS });
    const output = new m.Output({ format: new m.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new m.BufferTarget() });
    const c = await m.Conversion.init({ input, output, showWarnings: false });
    if (!c.isValid || !c.utilizedTracks.some(t => t.type === 'video')) throw new Error('no se puede reenvolver');
    c.onProgress = x => avance?.(x); await c.execute();
    return new File([output.target.buffer], archivo.name, { type: 'video/mp4' });
  }

  async function convertir(archivo, avance) {
    let w;
    if (location.protocol === 'file:') {
      const t = await (await fetch(new URL('ffmpeg-obrero.js', BASE))).text();
      w = new Worker(URL.createObjectURL(new Blob([t.replace("'ffmpeg-core.js'", `'${new URL('ffmpeg-core.js', BASE)}'`).replace("self.location.href.replace(/[^/]*$/, '')", `'${BASE}'`)], { type: 'text/javascript' })));
    } else w = new Worker(new URL('ffmpeg-obrero.js', BASE));
    try {
      const b = await new Promise((si, no) => {
        w.onmessage = ({ data }) => data.listo ? si(data.listo) : data.error ? no(new Error(data.error)) : avance?.(data.avance);
        w.onerror = () => no(new Error('no se pudo cargar el conversor')); w.postMessage({ archivo });
      });
      return new File([b], archivo.name, { type: 'video/mp4' });
    } finally { w.terminate(); }
  }

  /* alAvisar(texto, avance) informa si hace falta convertir */
  async function abrirMedio(archivo, alAvisar) {
    if (!esVideo(archivo)) {
      const r = await window.Formatos.abrir(archivo, () => alAvisar?.('Abriendo el formato'));
      const e = Math.min(1, 2560 / Math.max(r.ancho, r.alto)), c = crear('canvas', { width: Math.round(r.ancho * e), height: Math.round(r.alto * e) }), g = c.getContext('2d');
      g.imageSmoothingQuality = 'high'; g.drawImage(r.fuente, 0, 0, c.width, c.height);
      return { id: id(), tipo: 'foto', nombre: archivo.name || 'Foto', fuente: c, ancho: c.width, alto: c.height, dura: 60, tira: [{ t: 0, c }] };
    }
    let r, usado = archivo;
    try { r = await probar(archivo); }
    catch {
      alAvisar?.('Preparando el video', 0);
      try { usado = await reenvolver(archivo, x => alAvisar?.('Preparando el video', x)); r = await probar(usado); }
      catch { alAvisar?.('Convirtiendo el video. La primera vez tarda más', 0); usado = await convertir(archivo, x => alAvisar?.('Convirtiendo el video', x)); r = await probar(usado); }
    }
    return { id: id(), tipo: 'video', nombre: archivo.name || 'Video', archivo: usado, url: r.url, ancho: r.ancho, alto: r.alto, dura: r.dura, tira: [], v: r.v };
  }

  async function abrirAudio(archivo) {
    const url = URL.createObjectURL(archivo), a = crear('audio', { src: url, preload: 'auto' });
    try { const p = esperar(a, 'loadedmetadata'); a.load(); await p; if (!(a.duration > 0)) throw 0; }
    catch { URL.revokeObjectURL(url); throw new Error('no se puede leer'); }
    return { id: id(), tipo: 'audio', nombre: (archivo.name || 'Audio').replace(/\.[^.]+$/, ''), archivo, url, dura: a.duration, el: a };
  }

  // Miniaturas para la línea de tiempo
  async function hacerTira(m, alHaber) {
    if (m.tipo !== 'video' || m.tira.length) return;
    const v = m.v, n = Math.round(lim(m.dura / 1.2, 4, 36)), h = 112, w = Math.max(2, Math.round(h * m.ancho / m.alto));
    try {
      for (let i = 0; i < n; i++) {
        const t = Math.min(m.dura - .05, (i + .3) * m.dura / n); await irA(v, t);
        const c = crear('canvas', { width: w, height: h }); c.getContext('2d').drawImage(v, 0, 0, w, h); m.tira.push({ t, c }); alHaber?.();
      }
    } catch { /* la línea de tiempo funciona sin miniaturas */ }
    v.removeAttribute('src'); v.load(); m.v = null;
  }

  /* ---------- Tiempo ---------- */

  const TRANSICIONES = [['corte', 'Corte'], ['fundido', 'Fundido'], ['negro', 'A negro'], ['barrido', 'Barrido'], ['destello', 'Destello'], ['zoom', 'Acercar'], ['desliza', 'Deslizar']];
  const duraClip = c => Math.max(.05, (c.hasta - c.desde) / c.vel);

  // Cada clip empieza donde termina el anterior, menos lo que se encima en la transición
  function tramos(p) {
    let t = 0; const l = [];
    p.clips.forEach((c, i) => {
      const d = duraClip(c), sig = p.clips[i + 1];
      const encima = sig && c.trans.tipo !== 'corte' ? Math.min(c.trans.dura, d * .45, duraClip(sig) * .45) : 0;
      l.push({ c, i, ini: t, fin: t + d, d, encima }); t += d - encima;
    });
    return l;
  }
  const total = p => { const l = tramos(p); return l.length ? l.at(-1).fin : 0; };
  const enFuente = (s, t) => lim(s.c.desde + (t - s.ini) * s.c.vel, s.c.desde, s.c.hasta - 1e-3);
  function activos(p, t) {
    const l = tramos(p), a = l.filter(s => t >= s.ini - 1e-6 && t < s.fin - 1e-6);
    return a.length ? a.slice(0, 2) : l.length ? [t <= 0 ? l[0] : l.at(-1)] : [];
  }

  /* ---------- Composición ---------- */

  const FORMATOS = [['original', 'Original'], ['0.5625', '9:16'], ['0.8', '4:5'], ['1', '1:1'], ['1.7778', '16:9'], ['2.39', 'Cine']];
  const FONDOS = [['negro', 'Negro'], ['difuso', 'Difuminado'], ['llenar', 'Llenar']];
  const ESTILOS = {
    titulo: { t: 'Título', fuente: h => `800 ${h}px Archivo`, ancho: '125%', color: '#f8ece0' },
    limpio: { t: 'Limpio', fuente: h => `600 ${h}px Archivo`, ancho: '100%', color: '#ffffff' },
    neon: { t: 'Neón', fuente: h => `650 ${h}px Archivo`, ancho: '112%', color: '#ff5a3c', brillo: true },
    maquina: { t: 'Máquina', fuente: h => `400 ${h}px "Courier New", Courier, monospace`, color: '#e9e2d3' },
    fecha: { t: 'Fecha', fuente: h => `700 ${h}px "Courier New", Courier, monospace`, color: '#ff9a3d', brillo: true }
  };
  const ANIMACIONES = [['nada', 'Sin animar'], ['aparece', 'Aparecer'], ['sube', 'Subir'], ['descifra', 'Descifrar']];

  function tamano(p, medios, lado) {
    let r;
    if (p.formato === 'original') { const c = p.clips[0], m = medios.get(c.medio), v = c.look.geo.giro % 2, w = v ? m.alto : m.ancho, h = v ? m.ancho : m.alto; r = c.look.geo.razon === 'original' ? w / h : Number(c.look.geo.razon); }
    else r = Number(p.formato);
    const par = x => Math.max(2, Math.round(x / 2) * 2);
    return r >= 1 ? [par(lado), par(lado / r)] : [par(lado * r), par(lado)];
  }

  const apoyo = {};
  const capa = (n, w, h) => { const c = apoyo[n] ??= crear('canvas'); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c; };

  /* graduar(clip, fuente, w, h, t) devuelve un lienzo con el cuadro ya editado, del tamaño que pida medir(clip) */
  function ponerClip(g, W, H, s, t, p, fuente, graduar, medir) {
    const r = medir(s.c), llenar = p.fondo === 'llenar', R = W / H;
    let w, h; if (llenar ? r < R : r > R) { w = W; h = W / r; } else { h = H; w = H * r; }
    const f = fuente(s, enFuente(s, t)); if (!f) return false;
    const c = graduar(s.c, f, Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), t); if (!c) return false;
    if (p.fondo === 'difuso' && Math.abs(r - R) / R > .012) {
      const a = capa('b1', 24, Math.max(2, Math.round(24 / r))), b = capa('b2', 160, Math.max(2, Math.round(160 / r)));
      a.getContext('2d').drawImage(c, 0, 0, a.width, a.height); const gb = b.getContext('2d'); gb.imageSmoothingQuality = 'high'; gb.drawImage(a, 0, 0, b.width, b.height);
      const e = Math.max(W / w, H / h) * 1.12; g.imageSmoothingQuality = 'high'; g.drawImage(b, (W - w * e) / 2, (H - h * e) / 2, w * e, h * e); g.fillStyle = 'rgb(0 0 0 / .4)'; g.fillRect(0, 0, W, H);
    }
    g.drawImage(c, Math.round((W - w) / 2), Math.round((H - h) / 2), Math.round(w), Math.round(h)); return true;
  }

  function componer(g, W, H, t, p, fuente, graduar, medir) {
    const a = activos(p, t); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    let bien = true;
    if (a.length < 2) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); if (a[0]) bien = ponerClip(g, W, H, a[0], t, p, fuente, graduar, medir); }
    else {
      const [x, y] = a, k = lim((t - y.ini) / Math.max(.01, x.fin - y.ini), 0, 1), s = suave(k), tipo = x.c.trans.tipo;
      const A = capa('A', W, H), B = capa('B', W, H);
      for (const [c, q] of [[A, x], [B, y]]) { const gc = c.getContext('2d'); gc.fillStyle = '#000'; gc.fillRect(0, 0, W, H); bien = ponerClip(gc, W, H, q, t, p, fuente, graduar, medir) && bien; }
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      if (tipo === 'fundido') { g.drawImage(A, 0, 0); g.globalAlpha = s; g.drawImage(B, 0, 0); }
      else if (tipo === 'negro') { g.globalAlpha = k < .5 ? 1 - suave(k * 2) : suave(k * 2 - 1); g.drawImage(k < .5 ? A : B, 0, 0); }
      else if (tipo === 'barrido') { g.drawImage(A, 0, 0); g.save(); g.beginPath(); g.rect(0, 0, W * s, H); g.clip(); g.drawImage(B, 0, 0); g.restore(); }
      else if (tipo === 'destello') {
        g.drawImage(k < .5 ? A : B, 0, 0); const f = Math.pow(1 - Math.abs(k * 2 - 1), 1.4), z = g.createRadialGradient(W * .7, H * .4, 0, W * .7, H * .4, Math.hypot(W, H) * (.4 + f));
        z.addColorStop(0, `rgb(255 236 205 / ${f})`); z.addColorStop(.5, `rgb(255 150 70 / ${f * .9})`); z.addColorStop(1, `rgb(190 40 10 / ${f * .5})`); g.globalCompositeOperation = 'screen'; g.fillStyle = z; g.fillRect(0, 0, W, H);
      } else if (tipo === 'zoom') {
        const e = 1 + s * .6, q = 1.35 - .35 * s; g.drawImage(A, (W - W * e) / 2, (H - H * e) / 2, W * e, H * e); g.globalAlpha = s; g.drawImage(B, (W - W * q) / 2, (H - H * q) / 2, W * q, H * q);
      } else if (tipo === 'desliza') { g.drawImage(A, -W * s, 0); g.drawImage(B, W * (1 - s), 0); }
      else g.drawImage(B, 0, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    for (const x of p.textos) if (t >= x.desde && t < x.hasta) escribir(g, W, H, x, t);
    return bien;
  }

  const LETRAS = 'ABCDEFGHKLMNOPRSTUVXYZ0123456789#/%';
  function escribir(g, W, H, x, t) {
    const e = ESTILOS[x.estilo], h = Math.min(W, H) * x.tam / 100 * .22 + 6, entra = lim((t - x.desde) / .55, 0, 1), sale = lim((x.hasta - t) / .35, 0, 1);
    let alfa = x.anima === 'nada' ? 1 : Math.min(x.anima === 'descifra' ? 1 : suave(entra), suave(sale)), dy = x.anima === 'sube' ? (1 - suave(entra)) * h * .7 : 0, texto = x.texto;
    if (x.anima === 'descifra' && entra < 1) { const n = entra * texto.length, s = Math.floor(t * 24); texto = [...texto].map((c, i) => i < n || /\s/.test(c) ? c : i < n + 5 ? LETRAS[(i * 7919 + s * 104729) % LETRAS.length] : ' ').join(''); }
    g.save(); g.globalAlpha = alfa; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = x.color || e.color;
    if ('fontStretch' in g) g.fontStretch = { '125%': 'expanded', '112%': 'semi-expanded' }[e.ancho] || 'normal';
    g.font = e.fuente(h); if ('letterSpacing' in g) g.letterSpacing = x.estilo === 'titulo' ? `${-h * .03}px` : '0px';
    const l = []; const max = W * .92;
    for (const linea of texto.split('\n')) { let a = ''; for (const w of linea.split(' ')) { const b = a ? a + ' ' + w : w; if (a && g.measureText(b).width > max) { l.push(a); a = w; } else a = b; } l.push(a); }
    const alto = h * 1.12, y0 = x.y * H - (l.length - 1) * alto / 2 + dy; let ancho = 0;
    l.forEach((s, i) => {
      const y = y0 + i * alto; ancho = Math.max(ancho, g.measureText(s).width);
      if (e.brillo) { g.shadowColor = g.fillStyle; for (const r of [.9, .35]) { g.shadowBlur = h * r; g.fillText(s, x.x * W, y); } g.shadowBlur = 0; if (x.estilo === 'neon') { g.save(); g.fillStyle = '#fff3ea'; g.globalAlpha *= .75; g.fillText(s, x.x * W, y); g.restore(); } }
      else { g.shadowColor = 'rgb(0 0 0 / .5)'; g.shadowBlur = h * .18; g.fillText(s, x.x * W, y); }
    });
    g.restore(); x.caja = [x.x - ancho / 2 / W, x.y - l.length * alto / 2 / H, ancho / W, l.length * alto / H];
  }

  /* ---------- Exportar ---------- */

  async function codecVideo(m, w, h, fps, bitrate) {
    for (const c of ['avc', 'hevc', 'vp9', 'av1', 'vp8']) if (await m.canEncodeVideo(c, { width: w, height: h, bitrate }).catch(() => false)) return c;
    return null;
  }

  // Audio ya decodificado de un medio, por trozos
  async function lectorAudio(m, medio) {
    if ('AudioDecoder' in window) try {
      const input = new m.Input({ source: new m.BlobSource(medio.archivo), formats: m.ALL_FORMATS }), pista = await input.getPrimaryAudioTrack();
      if (!pista) return null;
      if (await pista.canDecode()) { const s = new m.AudioBufferSink(pista); return (a, b) => s.buffers(a, b); }
    } catch { /* se intenta con el navegador */ }
    try {
      const c = new OfflineAudioContext(2, 1, 48000), b = await c.decodeAudioData(await medio.archivo.arrayBuffer());
      return async function* () { yield { buffer: b, timestamp: 0, duration: b.duration }; };
    } catch { return null; }
  }

  async function mezclar(m, p, medios, fin, alTrozo, cancelado) {
    const T = 20, HZ = 48000, l = tramos(p), lectores = new Map();
    const lector = async k => { if (!lectores.has(k)) lectores.set(k, await lectorAudio(m, medios.get(k))); return lectores.get(k); };
    let hay = false;
    const partes = [];
    for (const s of l) { const x = medios.get(s.c.medio); if (x.tipo === 'video' && s.c.vol > 0 && await lector(s.c.medio)) { hay = true; partes.push({ medio: s.c.medio, ini: s.ini, fin: s.fin, desde: s.c.desde, vel: s.c.vel, vol: s.c.vol / 100, entra: s.i ? l[s.i - 1].encima : 0, sale: s.encima }); } }
    if (p.musica && p.musica.vol > 0 && await lector(p.musica.medio)) { hay = true; const d = medios.get(p.musica.medio).dura; partes.push({ medio: p.musica.medio, ini: 0, fin: Math.min(fin, d - p.musica.desde), desde: p.musica.desde, vel: 1, vol: p.musica.vol / 100, entra: .15, sale: Math.min(1.2, fin / 4) }); }
    if (!hay) return false;
    for (let a = 0; a < fin - 1e-6; a += T) {
      if (cancelado()) return true;
      const d = Math.min(T, fin - a), c = new OfflineAudioContext(2, Math.max(1, Math.round(d * HZ)), HZ);
      for (const s of partes) {
        const x = Math.max(a, s.ini), y = Math.min(a + d, s.fin); if (y <= x) continue;
        const gan = c.createGain(); gan.connect(c.destination);
        const nivel = t => s.vol * Math.min(1, s.entra ? (t - s.ini) / s.entra : 1, s.sale ? (s.fin - t) / s.sale : 1);
        gan.gain.setValueAtTime(Math.max(0, nivel(x)), x - a);
        for (const q of [s.ini + s.entra, s.fin - s.sale, y]) if (q > x && q <= y) gan.gain.linearRampToValueAtTime(Math.max(0, nivel(q)), q - a);
        const f0 = s.desde + (x - s.ini) * s.vel, f1 = s.desde + (y - s.ini) * s.vel;
        for await (const { buffer, timestamp } of (await lector(s.medio))(f0, f1)) {
          const salto = Math.max(0, f0 - timestamp), queda = Math.min(buffer.duration - salto, f1 - timestamp - salto); if (queda <= 0) continue;
          const n = c.createBufferSource(); n.buffer = buffer; n.playbackRate.value = s.vel; n.connect(gan); n.start(Math.max(0, x - a + (timestamp + salto - f0) / s.vel), salto, queda);
        }
      }
      await alTrozo(await c.startRendering());
    }
    return true;
  }

  /* op: { lado, fps, graduar, medir, alAvanzar, cancelado } */
  async function exportar(p, medios, op) {
    if (!('VideoEncoder' in window)) throw new Error('codec');
    const m = await libreria(), [W, H] = tamano(p, medios, op.lado), fin = total(p), n = Math.max(1, Math.round(fin * op.fps));
    const bitrate = Math.round(lim(W * H * op.fps * .24, 3e6, 60e6)), codec = await codecVideo(m, W, H, op.fps, bitrate);
    if (!codec) throw new Error('codec');
    const mp4 = codec !== 'vp8', lienzo = crear('canvas', { width: W, height: H }), g = lienzo.getContext('2d', { alpha: false });
    const salida = new m.Output({ format: mp4 ? new m.Mp4OutputFormat({ fastStart: 'in-memory' }) : new m.WebMOutputFormat(), target: new m.BufferTarget() });
    const video = new m.CanvasSource(lienzo, { codec, bitrate, keyFrameInterval: 2 }); salida.addVideoTrack(video, { frameRate: op.fps });
    // El audio se prueba antes: si no hay sonido, el archivo sale sin pista
    const hayAudio = await hayAlgoDeAudio(m, p, medios); let audio = null;
    if (hayAudio) {
      let ca = mp4 ? 'aac' : 'opus';
      if (ca === 'aac' && !(await m.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 192e3 }).catch(() => false))) {
        try { (await import(new URL('aac.mjs', BASE))).registerAacEncoder(); } catch { ca = 'opus'; }
      }
      audio = new m.AudioBufferSource({ codec: ca, bitrate: 192e3 }); salida.addAudioTrack(audio);
    }
    await salida.start();
    const cierres = [];
    try {
      const sonido = audio ? mezclar(m, p, medios, fin, b => audio.add(b), op.cancelado).then(() => audio.close()) : Promise.resolve();
      sonido.catch(() => {});
      // Un lector de cuadros por clip, en orden, para decodificar cada cuadro una sola vez
      const lectores = new Map(), l = tramos(p);
      for (const s of l) {
        const x = medios.get(s.c.medio); if (x.tipo !== 'video') continue;
        lectores.set(s.c, async () => {
          const input = new m.Input({ source: new m.BlobSource(x.archivo), formats: m.ALL_FORMATS }), pista = await input.getPrimaryVideoTrack();
          if (!pista || !(await pista.canDecode())) return porElemento(x, s);
          const t0 = await pista.getFirstTimestamp(), lado = Math.max(x.ancho, x.alto), tope = op.lado * 1.5, e = lado > tope ? tope / lado : 1;
          const sumidero = new m.CanvasSink(pista, { poolSize: 3, ...(e < 1 ? { width: Math.round(x.ancho * e / 2) * 2 } : {}) }), tiempos = [];
          for (let i = Math.max(0, Math.ceil(s.ini * op.fps - 1e-6)); i < n && i / op.fps < s.fin - 1e-6; i++) tiempos.push(Math.max(t0, enFuente(s, i / op.fps)));
          const it = sumidero.canvasesAtTimestamps(tiempos); cierres.push(() => it.return?.()); let ultimo = null;
          return { async sig() { const r = await it.next(); if (r.value) ultimo = r.value.canvas; return ultimo; }, fin() { it.return?.(); } };
        });
      }
      const abiertos = new Map(), cuadros = new Map(), t0 = performance.now();
      for (let i = 0; i < n; i++) {
        if (op.cancelado()) { await salida.cancel(); return null; }
        const t = i / op.fps, a = activos(p, t);
        for (const [c, x] of abiertos) if (!a.some(s => s.c === c)) { x.fin(); abiertos.delete(c); }
        for (const s of a) {
          const x = medios.get(s.c.medio); if (x.tipo === 'foto') { cuadros.set(s.c, x.fuente); continue; }
          if (!abiertos.has(s.c)) abiertos.set(s.c, await lectores.get(s.c)());
          cuadros.set(s.c, await abiertos.get(s.c).sig(enFuente(s, t)));
        }
        componer(g, W, H, t, p, s => cuadros.get(s.c), op.graduar, op.medir);
        await video.add(t, 1 / op.fps);
        if (i % 5 === 0) { const h = (i + 1) / n; op.alAvanzar(h, i > 8 ? (performance.now() - t0) / h * (1 - h) / 1000 : null); await new Promise(r => setTimeout(r)); }
      }
      video.close(); await sonido; await salida.finalize();
      return { blob: new Blob([salida.target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' }), ext: mp4 ? 'mp4' : 'webm', ancho: W, alto: H, compatible: codec === 'avc' || codec === 'hevc' };
    } catch (e) { try { await salida.cancel(); } catch { /* ya cerrada */ } throw e; }
    finally { cierres.forEach(f => f()); }
  }
  async function hayAlgoDeAudio(m, p, medios) {
    if (p.musica && p.musica.vol > 0) return true;
    for (const c of p.clips) { const x = medios.get(c.medio); if (x.tipo === 'video' && c.vol > 0 && await lectorAudio(m, x)) return true; }
    return false;
  }
  // Si WebCodecs no lee el video pero el navegador sí, se toma cuadro por cuadro del reproductor
  function porElemento(x) {
    const v = elemento(x.url); v.muted = true; let listo;
    return { async sig(t) { listo ??= esperar(v, 'loadeddata'); await listo; await irA(v, t); return v; }, fin() { v.removeAttribute('src'); v.load(); } };
  }

  window.Video = { esVideo, esAudio, abrirMedio, abrirAudio, hacerTira, elemento, irA, tramos, total, activos, enFuente, duraClip, componer, tamano, exportar, id, lim, TRANSICIONES, FORMATOS, FONDOS, ESTILOS, ANIMACIONES };
})();
