# Revela

Editor de fotos con look de película nocturna. Funciona en el navegador del celular y de la computadora, y puedes usar tus propios presets.

Las fotos se procesan en tu dispositivo. No se suben a ningún servidor.

## Qué hace

- **Presets:** trae Cine noche, Día a noche, Tranvía, Neón, Atardecer y Blanco y negro.
- **Importar:** abre presets de Lightroom (`.xmp`), LUT 3D (`.cube`) y presets exportados de Revela (`.json`).
- **Guardar:** crea tus presets con los ajustes que hiciste, y expórtalos para pasarlos a otro dispositivo.
- **Luz y color:** exposición, contraste, sombras, temperatura, ajuste color por color y tinte por zonas.
- **Efectos de película:** resplandor rojo en las luces (halation), desenfoque, movimiento, grano, negros lavados y viñeta.
- **Recorte:** formatos 1:1, 4:5, 3:4, 9:16 y 16:9, girar y reflejar.

## Cómo abrirla

En la computadora, descarga el proyecto y abre `index.html`. No hay que instalar nada.

Para probarla en una dirección local:

```bash
python3 -m http.server 8000
```

Luego entra a `http://localhost:8000`.

### En el celular, con GitHub Pages

1. En el repositorio, entra a **Settings > Pages**.
2. En **Branch** elige `main` y la carpeta `/ (root)`, y guarda.
3. Abre la dirección que te da GitHub y agrégala a tu pantalla de inicio.

Con un plan gratuito de GitHub, Pages necesita que el repositorio sea público.

## Actualizaciones

Sube tus cambios a la rama `main` y GitHub Pages los publica solo, normalmente en unos minutos:

```bash
git add -A
git commit -m "Describe el cambio"
git push
```

Quien tenga Revela abierta verá el aviso "Hay una versión nueva" con el botón **Actualizar**. Si estaba cerrada, se abre ya actualizada. Los presets guardados no se borran.

La app revisa si hay cambios al abrirla, al volver a ella y cada 15 minutos. Esto funciona en la versión publicada, no al abrir `index.html` como archivo.

## Límites

- Los `.xmp` se aproximan: Revela lee los ajustes principales, las curvas y los colores, pero no usa el mismo motor que Lightroom. Las máscaras y los perfiles de cámara se ignoran.
- La foto guardada mide como máximo 4096 px en su lado más largo.
- Las fotos HEIC del iPhone se abren en Safari. En otros navegadores puede ser necesario pasarlas a JPG.
- Los presets se guardan en el navegador. Si borras sus datos, se pierden: exporta los que te importen.

## Archivos

| Archivo | Para qué sirve |
| --- | --- |
| `motor.js` | Procesa la imagen con WebGL 2 |
| `presets.js` | Presets incluidos, lectura de archivos y guardado |
| `app.js` | Interfaz |
| `sw.js` | Uso sin internet |
| `presets/` | Presets "Heber Cine" para Lightroom y otros editores |

La fuente Archivo se distribuye con licencia SIL Open Font License, incluida en `fuentes/`.
