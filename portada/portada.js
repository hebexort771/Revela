(function () {
  'use strict';

  /* ---------- Foto que se recorre al bajar ---------- */
  const tomas = [...document.querySelectorAll('.toma')], secciones = [...document.querySelectorAll('section')];
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  const ANCHO = 1500, ALTO = 2000;
  // Punto de la foto en el centro de la pantalla y acercamiento, por sección
  const CAMARA = [[.47, .37, 1], [.55, .4, 1.1], [.41, .36, 1.35], [.68, .7, 1.08], [.5, .84, 1.15], [.66, .66, 1]];

  document.documentElement.classList.add('movil');
  const cargar = () => document.querySelectorAll('img[data-src]').forEach(i => { i.src = i.dataset.src; i.removeAttribute('data-src'); });
  if (document.readyState === 'complete') cargar(); else addEventListener('load', cargar);

  const suave = t => t * t * (3 - 2 * t), limitar = (x, a, b) => Math.min(b, Math.max(a, x));
  let actual = null, andando = false;

  // Posición continua: 0 en el inicio, 1 cuando el segundo título llega abajo, etc.
  function avance() {
    const fin = secciones.map(s => s.offsetTop + s.offsetHeight - innerHeight), y = scrollY;
    for (let i = 1; i < fin.length; i++) if (y < fin[i]) return i - 1 + limitar((y - fin[i - 1]) / (fin[i] - fin[i - 1]), 0, 1);
    return fin.length - 1;
  }

  function colocar(p) {
    const i = Math.min(CAMARA.length - 2, Math.floor(p)), t = suave(p - i), a = quieto.matches ? CAMARA[0] : CAMARA[i], b = quieto.matches ? a : CAMARA[i + 1];
    const [fx, fy, z] = a.map((v, k) => v + (b[k] - v) * t);
    const W = tomas[0].clientWidth, H = tomas[0].clientHeight, e = Math.max(W / ANCHO, H / ALTO) * z;
    const x = limitar(W / 2 - fx * ANCHO * e, W - ANCHO * e, 0), y = limitar(H / 2 - fy * ALTO * e, H - ALTO * e, 0);
    tomas.forEach((n, k) => {
      const corte = k ? 100 - suave(limitar((p - k + .8) / .6, 0, 1)) * 100 : 0;
      n.style.visibility = corte >= 100 ? 'hidden' : '';
      if (k) n.style.clipPath = `inset(0 0 0 ${corte}%)`;
      n.firstElementChild.style.transform = `translate3d(${x}px,${y}px,0) scale(${e})`;
    });
  }

  function cuadro() {
    const meta = avance(); actual ??= meta;
    actual += (meta - actual) * (quieto.matches ? 1 : .12);
    if (Math.abs(meta - actual) < .0005) { actual = meta; andando = false; } else requestAnimationFrame(cuadro);
    colocar(actual);
  }
  const mover = () => { if (!andando) { andando = true; requestAnimationFrame(cuadro); } };
  addEventListener('scroll', mover, { passive: true }); addEventListener('resize', mover); document.fonts?.ready.then(mover); cuadro();

  /* ---------- Grano ---------- */
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), d = g.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 128 + (Math.random() + Math.random() + Math.random() - 1.5) * 150; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); document.querySelector('.grano').style.backgroundImage = `url(${c.toDataURL()})`;

  /* ---------- Colección ----------
     Sale de la lista de presets de la app y se dibuja aquí mismo:
     al agregar un preset en app/presets.js, aparece solo. */
  const looks = document.getElementById('looks');
  const pedirScript = src => new Promise((si, no) => { const s = document.createElement('script'); s.src = src; s.onload = si; s.onerror = no; document.head.append(s); });
  async function coleccion() {
    const foto = new Image(); foto.src = 'portada/base.webp';
    await Promise.all([pedirScript('app/motor.js'), pedirScript('app/presets.js'), pedirScript('app/efectos.js'), foto.decode()]);
    const { INCLUIDOS, efectivos, tablaCurva, lutCine } = window.Presets, { profundidad, odometro, descifrar } = window.Efectos;
    const lista = INCLUIDOS.filter(p => p.grupo), motor = new window.Motor(document.createElement('canvas')), luts = {};
    motor.ponerFoto(foto, foto.naturalWidth, foto.naturalHeight);
    const cuenta = odometro(); cuenta.ver('00'); document.getElementById('cuenta').append(cuenta);
    const cartas = lista.map(p => {
      const a = document.createElement('a'), c = document.createElement('canvas'); c.width = 420; c.height = 560;
      a.href = 'app/?look=' + p.id; a.setAttribute('aria-label', `Abrir Revela con ${p.nombre}`); a.append(c); return a;
    });
    looks.append(...cartas);
    const carrusel = profundidad(looks, { giro: 38, junta: 46, encoge: .12, alCentrar: i => descifrar(document.getElementById('look'), lista[i].nombre) });
    carrusel.ir(Math.floor(lista.length / 2), false);
    new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { cuenta.ver(lista.length); o.disconnect(); } }, { threshold: .6 }).observe(looks);
    document.querySelector('.cuenta').setAttribute('aria-label', `${lista.length} looks`);
    // Primero las que se ven, desde el centro hacia afuera
    const medio = Math.floor(lista.length / 2), orden = lista.map((_, i) => i).sort((a, b) => Math.abs(a - medio) - Math.abs(b - medio));
    for (const i of orden) {
      const p = lista[i]; if (p.lut) luts[p.lut] ??= motor.subirLut(lutCine(p.lut === 'dia-noche'));
      motor.dibujar(840, 1120, efectivos(p.v, p, 1), { corte: [0, 0, 1, 1], giro: 0, espejo: false }, tablaCurva(p.curva, 1), luts[p.lut], 1);
      const g = cartas[i].firstChild.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(motor.lienzo, 0, 0, 420, 560); cartas[i].classList.add('lista');
      await new Promise(requestAnimationFrame);
    }
    motor.liberar(); motor.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  if (looks) new IntersectionObserver((e, o) => {
    if (!e[0].isIntersecting) return; o.disconnect();
    coleccion().catch(() => document.querySelector('.coleccion').remove());
  }, { rootMargin: '1200px' }).observe(looks);

  /* ---------- Video de muestra: se carga y se mueve solo a la vista ---------- */
  const muestra = document.querySelector('.cinta video');
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && muestra.dataset.src) { muestra.src = muestra.dataset.src; delete muestra.dataset.src; if (quieto.matches) muestra.controls = true; }
    if (quieto.matches) return; if (e.isIntersecting) muestra.play().catch(() => (muestra.controls = true)); else muestra.pause();
  }, { rootMargin: '300px' }).observe(muestra);

  /* ---------- Descargar ----------
     Detecta el equipo, baja el instalador que le toca y explica cómo abrirlo. */
  const ua = navigator.userAgent, toca = navigator.maxTouchPoints > 1, ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && toca);
  const equipo = ipad || /iPhone|iPod/.test(ua) ? 'iphone' : /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'windows' : /Mac/.test(ua) ? 'mac' : /CrOS/.test(ua) ? null : /Linux/.test(ua) ? 'linux' : null;
  const NOMBRE = { mac: 'Mac', windows: 'Windows', android: 'Android', iphone: 'iPhone', linux: 'Linux' };
  const SIN_FIRMA = 'El aviso sale porque la app no está en una tienda oficial.';
  const PASOS = {
    mac: ['En tu Mac', ['Abre el archivo y arrastra Revela a Aplicaciones.', 'Ábrela. Si macOS la bloquea, toca Listo.', 'En Ajustes del Sistema, Privacidad y seguridad, elige Abrir de todos modos.'], SIN_FIRMA],
    windows: ['En Windows', ['Abre el archivo descargado.', 'Si aparece un aviso azul, toca Más información.', 'Elige Ejecutar de todas formas.'], SIN_FIRMA],
    android: ['En Android', ['Abre el archivo descargado.', 'Si lo pide, permite instalar desde tu navegador.', 'Toca Instalar.'], SIN_FIRMA],
    linux: ['En Linux', ['En las propiedades del archivo, permite ejecutarlo como programa.', 'Ábrelo con doble clic.'], ''],
    deb: ['En Linux', ['Abre el archivo con tu instalador de programas.', 'Toca Instalar.'], ''],
    iphone: [ipad ? 'En tu iPad' : 'En tu iPhone', ['Abre Revela en Safari.', 'Toca Compartir.', 'Elige Agregar a inicio.'], 'Queda como una app: a pantalla completa y con su ícono.']
  };
  const enlaces = [...document.querySelectorAll('.equipos a')], pasos = document.getElementById('pasos');
  let mio = enlaces.find(a => a.dataset.para === equipo);
  // Chrome y Edge dicen si la Mac tiene Intel; en los demás se propone la de chip Apple
  if (equipo === 'mac') navigator.userAgentData?.getHighEntropyValues?.(['architecture']).then(d => { if (d.architecture === 'x86') { mio = enlaces.find(a => /x64/.test(a.href)); nombrar(); } }).catch(() => {});

  function explicar(a) {
    const [titulo, lista, nota] = PASOS[/\.deb$/.test(a.href) ? 'deb' : a.dataset.para], iphone = a.dataset.para === 'iphone', otra = document.getElementById('otraVez');
    document.getElementById('tituloPasos').textContent = titulo;
    document.getElementById('listaPasos').replaceChildren(...lista.map(t => { const li = document.createElement('li'); li.textContent = t; return li; }));
    document.getElementById('notaPasos').textContent = nota; document.getElementById('notaPasos').hidden = !nota;
    otra.textContent = iphone ? 'Abrir Revela' : 'Descargar otra vez'; otra.href = iphone ? 'app/' : a.href; pasos.showModal();
  }
  for (const a of enlaces) a.addEventListener('click', e => { if (a.dataset.para === 'iphone') e.preventDefault(); explicar(a); });
  pasos.addEventListener('click', e => { if (e.target === pasos) pasos.close(); });

  const nombrar = () => {
    if (!mio) return;
    for (const b of document.querySelectorAll('.descargar')) b.textContent = equipo === 'iphone' ? 'Poner en mi ' + (ipad ? 'iPad' : 'iPhone') : 'Descargar para ' + NOMBRE[equipo];
    document.getElementById('equipo').textContent = equipo === 'mac' ? (/x64/.test(mio.href) ? 'Para Mac con Intel.' : 'Para Mac con chip Apple.') : equipo === 'windows' ? 'Para Windows 10 y 11.' : equipo === 'android' ? 'Para Android 10 o más nuevo.' : equipo === 'linux' ? 'Un archivo que abre sin instalar.' : 'Se agrega desde Safari.';
  };
  nombrar();
  for (const b of document.querySelectorAll('.descargar')) b.addEventListener('click', () => mio ? mio.click() : document.getElementById('instalar').scrollIntoView({ block: 'end' }));
  // Quien llega desde la app con #instalar cae en las descargas, ya con todo medido
  if (location.hash === '#instalar') document.fonts.ready.then(() => document.getElementById('instalar').scrollIntoView({ block: 'end' }));
})();
