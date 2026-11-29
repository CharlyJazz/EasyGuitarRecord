---
name: color-luz-calida
description: >-
  OBLIGATORIO en todo video con tomas grabadas en el estudio: la iluminación son bombitas redondas
  clásicas de luz cálida (incandescentes), así que la cámara graba todo amarillento. Medir la
  dominante con tools/balance_blancos.py y neutralizarla con el Gain R/G/B de src/color.tsx en
  Remotion (sin DaVinci). Usar siempre al montar una toma, y cuando pidan "sacale lo amarillo",
  "corregí el color", "balance de blancos", "se ve naranja/cálido", o comparen con DaVinci.
---

# Color: la luz cálida del estudio

**Regla: ninguna toma del estudio se entrega sin esta corrección.** No es un retoque estético: la
iluminación son bombitas redondas clásicas de luz cálida y la cámara no las compensa del todo. Medido
sobre una toma cruda (2026-11-21), la pared blanca da **R 215 · G 196 · B 172**: falta azul, sobra
rojo → amarillo/naranja. Una corrección típica para ese estudio da Gain ≈ **R 0,93 · G 1,01 · B 1,15**
(es el valor por defecto de la base), pero se mide en cada video: cambia con el ángulo, la hora y qué
lámparas estén prendidas.

## 1. Medir (no a ojo)

```bash
uv run --no-project --python 3.11 --with numpy python -I tools/balance_blancos.py public/tomas/toma.mp4
#  --zona x,y,ancho,alto   (repetible) para medir un rectángulo de pared concreto en vez del automático
```

Automático = "white patch" robusto: en 8 cuadros repartidos toma los píxeles más claros que no están
quemados (percentil 90–99 de luma, ningún canal ≥ 245), que en el estudio son la pared y el techo blancos,
y calcula el Gain que los deja grises **sin cambiar la luma** (pesos Rec. 709). Imprime la línea
`COLOR_TOMA` lista para pegar. Verificado: automático y zonas de pared dan la misma dominante
(R/G 1,085 vs 1,092 · B/G 0,876 vs 0,875).

Si la toma tiene algo grande y claro que NO es blanco (una remera clara, una pantalla) usar `--zona` sobre la pared.

## 2. Aplicar en Remotion

`src/color.tsx` (ya en la base):
- `COLOR_TOMA` → pegar ahí lo medido.
- `useColorToma()` → `[svg, estilo]`; va en **cada** `<OffthreadVideo>` de una toma (la `Toma` de
  `ui/comunes.tsx` ya lo usa; una escena propia tiene que hacerlo a mano: `{svg}` + `style={{...estilo}}`).
  Solo las tomas: los gráficos, textos y la partitura NO se corrigen.
- Es un `feColorMatrix` con `color-interpolation-filters="sRGB"` (Gain sobre la señal codificada, como
  DaVinci) + `saturate`. Con el default de SVG (linearRGB) los números NO equivalen a los de DaVinci.
- En el Studio los valores aparecen como controles (props → `color`) para probar en vivo. Lo que quede
  bien, pasarlo a `COLOR_TOMA` (el Studio no puede guardarlo solo porque los defaultProps se arman en un loop).

## 3. Verificar en un cuadro RENDERIZADO

```bash
npx remotion still src/index.ts <id> /tmp/still.png --frame=240
```

Medir la pared en el still (no en el fuente: Chrome convierte YUV→RGB distinto que ffmpeg). Neutro =
R, G, B de la pared a ±5 entre sí. Referencia 2026-11-21: pared cruda (228, 209, 184) → corregida
(212, 212, 211); la piel quedó (216, 168, 119), casi igual a la corrección que el creador hizo en DaVinci.

Si la piel queda pálida después de neutralizar: subir `saturacion` a 1,04–1,10, **no** devolverle
calidez a toda la imagen.

## Si el creador corrige en DaVinci

Medir su export con el mismo método: le sirve de referencia, y si le gusta un look, exportar la LUT
(`.cube`) y aplicarla con ffmpeg `lut3d` en lugar del Gain.
