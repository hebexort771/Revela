/* Convierte videos que el navegador no entiende (AVI, WMV, FLV, MPEG, VOB...) a MP4. Corre aparte para no trabar la app. */
importScripts('ffmpeg-core.js');
let dura = 0;
onmessage = async ({ data }) => {
  try {
    const base = self.location.href.replace(/[^/]*$/, '');
    const ff = await createFFmpegCore({ locateFile: f => base + f, mainScriptUrlOrBlob: base + 'ffmpeg-core.js#' + btoa(JSON.stringify({ wasmURL: base + 'ffmpeg-core.wasm', workerURL: '' })) });
    ff.setLogger(({ message }) => {
      let m = /Duration: (\d+):(\d+):([\d.]+)/.exec(message); if (m && !dura) dura = m[1] * 3600 + m[2] * 60 + +m[3];
      m = /time=(\d+):(\d+):([\d.]+)/.exec(message); if (m && dura) postMessage({ avance: Math.min(1, (m[1] * 3600 + m[2] * 60 + +m[3]) / dura) });
    });
    ff.FS.mkdir('/e'); ff.FS.mount(ff.FS.filesystems.WORKERFS, { files: [new File([data.archivo], 'entrada')] }, '/e');
    const codigo = ff.exec('-i', '/e/entrada', '-map', '0:v:0?', '-map', '0:a:0?', '-vf', "scale='min(1920,iw)':'min(1920,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,format=yuv420p", '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '17', '-c:a', 'aac', '-b:a', '192k', '-movflags', 'faststart', 'salida.mp4');
    const d = ff.FS.readFile('salida.mp4');
    if (codigo !== 0 || d.length < 1000) throw new Error('no se pudo convertir');
    postMessage({ listo: d.buffer }, [d.buffer]);
  } catch (e) { postMessage({ error: String(e?.message || e) }); }
};
