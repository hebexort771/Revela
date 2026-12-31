# Lueur

Antes se llamaba Revela. El repositorio, las direcciones y el instalador de Android conservan ese nombre por ahora, para que las apps instaladas sigan recibiendo mejoras.

Editor de fotos y videos con look de película. Hay app para Mac, Windows, Linux y Android, y también funciona en el navegador sin instalar nada.

Las fotos y los videos se procesan en tu dispositivo. No se suben a ningún servidor.

## Qué hace

- **33 looks** en cinco grupos: Cinta, Noche, Cine, Película y Blanco y negro. Sirven para fotos y para videos.
- **Video:** une clips y fotos, corta, divide, reordena y cambia la velocidad. Agrega transiciones, texto animado y música. Exporta en 720p, 1080p o 4K, a 24, 30 o 60 cuadros.
- **Tus presets:** importa los de Lightroom (`.xmp`), LUT 3D (`.cube`) y los de Lueur (`.json`). También puedes guardar los tuyos, ordenarlos y exportarlos.
- **Efectos de película y de lente:** polvo, rayas, parpadeo, temblor, VHS, fugas de luz, resplandor rojo, niebla, destello anamórfico, aberración de color, grano, densidad, negros lavados, reflejo de cabeza y larga exposición.
- **Formatos de video:** MP4, MOV, MKV, WebM, AVI, WMV, FLV, MPG, TS, 3GP y VOB, entre otros.
- **Formatos de foto:** JPG, PNG, WebP, AVIF, HEIC, TIFF, PSD, JPEG XL, JPEG 2000, EXR, TGA y RAW de cámara, entre otros.
- **Exportar:** medidas listas para Instagram, Historias y TikTok, Facebook y X, o tamaño máximo. JPG o PNG.

## Agregar un look

Suma una entrada a la lista `INCLUIDOS` de `app/presets.js`. Aparece en la app y también en el carrusel de la página de inicio, con el número de looks actualizado.

## Usarla

| Equipo | Descarga |
| --- | --- |
| Mac con chip Apple | [Lueur-mac-arm64.dmg](https://github.com/hebexort771/Revela/releases/latest/download/Lueur-mac-arm64.dmg) |
| Mac con Intel | [Lueur-mac-x64.dmg](https://github.com/hebexort771/Revela/releases/latest/download/Lueur-mac-x64.dmg) |
| Windows | [Lueur-windows.exe](https://github.com/hebexort771/Revela/releases/latest/download/Lueur-windows.exe) |
| Linux | [AppImage](https://github.com/hebexort771/Revela/releases/latest/download/Lueur-linux.AppImage) o [.deb](https://github.com/hebexort771/Revela/releases/latest/download/Lueur-linux.deb) |
| Android 10 o más nuevo | [Revela.apk](https://hebexort771.github.io/Revela/descargas/Revela.apk) |
| iPhone y iPad | Abre la app en Safari y elige Compartir > Agregar a inicio |
| Cualquier navegador | https://hebexort771.github.io/Revela/app/ |

Mac, Windows y Android avisan que la app es de un desarrollador no verificado, porque no está firmada con una cuenta de pago. La [página](https://hebexort771.github.io/Revela/#instalar) explica cómo abrirla en cada uno.

Para probar el proyecto en tu computadora:

```bash
python3 -m http.server 8000
```

Luego entra a `http://localhost:8000`.

## Actualizaciones

Sube tus cambios a la rama `main` y GitHub Pages los publica solo, normalmente en unos minutos:

```bash
git add -A
git commit -m "Describe el cambio"
git push
```

Quien tenga Lueur abierta verá el aviso "Hay una versión nueva" con el botón **Actualizar**. Si estaba cerrada, se abre ya actualizada. Los presets guardados no se borran.

La app revisa si hay cambios al abrirla, al volver a ella y cada 15 minutos. También hay un botón en Ajustes. Las novedades que se muestran ahí salen de `app/novedades.js`.

Las apps instaladas abren la versión publicada, así que reciben lo mismo sin reinstalar. Solo hace falta un instalador nuevo si cambia algo dentro de `nativo/`:

- **Escritorio:** sube `version` en `nativo/escritorio/package.json`. Al hacer push, GitHub arma los instaladores, comprueba que abran y los publica en Releases.
- **Android:** sube `versionCode` y `versionName` en `AndroidManifest.xml` y `version()` en `Principal.java`, y ejecuta `nativo/android/compilar.sh` con la misma llave de firma. La llave no está en el repositorio.
- En los dos casos, pon el número nuevo en `descargas/versiones.json` para que la app avise.

## Límites

- Las redes sociales siempre vuelven a comprimir las fotos. Lueur las entrega en la medida de cada red para que se pierda lo menos posible.
- De un RAW se usa la foto JPG de alta calidad que la cámara guarda adentro, no los datos crudos del sensor.
- Algunos formatos necesitan un decodificador que se descarga la primera vez: hasta 16 MB para fotos y 32 MB para videos como AVI, WMV o FLV.
- Al cambiar la velocidad de un clip también cambia el tono de su audio.
- Los proyectos de video no se guardan al cerrar la app. Exporta antes de salir.
- Los `.xmp` se aproximan: no se usa el mismo motor que Lightroom, y las máscaras y los perfiles de cámara se ignoran.
- La foto se trabaja con un máximo de 6144 px en computadora y 4096 px en celular, en su lado más largo.
- Los presets se guardan en el navegador. Si borras sus datos, se pierden: exporta los que te importen.

## Archivos

| Archivo | Para qué sirve |
| --- | --- |
| `index.html` y `portada/` | Página de inicio |
| `app/motor.js` | Procesa la imagen con WebGL 2 |
| `app/presets.js` | Presets incluidos, lectura de archivos y guardado |
| `app/formatos.js` | Abre los formatos de foto |
| `app/efectos.js` | Transiciones |
| `app/video.js` | Lee, combina y exporta video |
| `app/editor.js` | Línea de tiempo y herramientas de video |
| `app/novedades.js` | Versiones y cambios |
| `app/app.js` | Interfaz |
| `app/vendor/` | Decodificadores de otros proyectos, con sus licencias en `LEEME.txt` |
| `nativo/` | Apps de escritorio (Electron) y de Android |
| `descargas/` | APK y números de versión |
| `app/sw.js` | Uso sin internet |
| `sw.js` y `app.js` | Retiran la primera versión, que estaba en la raíz |
| `presets/` | Presets "Heber Cine" para Lightroom y otros editores |

La fuente Archivo se distribuye con licencia SIL Open Font License, incluida en `fuentes/`.
