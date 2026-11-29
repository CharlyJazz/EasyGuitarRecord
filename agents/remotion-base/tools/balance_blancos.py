"""Mide la dominante de color de una toma y calcula el Gain R/G/B para neutralizarla (src/color.tsx).

Por qué existe: la luz del estudio son bombitas incandescentes cálidas → todas las tomas salen
amarillentas (pared blanca cruda medida: R 215 · G 196 · B 172). Corregirlo es OBLIGATORIO en cada video.

Método ("white patch" robusto): en varios cuadros repartidos por la toma toma los píxeles más claros que
NO están quemados (percentil 90–99 de luma, ningún canal ≥ 245) — en el estudio son la pared y el techo
blancos — y calcula la ganancia que los deja grises sin cambiar la luma (pesos Rec. 709).
Con --zona se mide un rectángulo concreto en lugar del automático (x,y,ancho,alto en píxeles del video).

uv run --no-project --python 3.11 --with numpy python -I tools/balance_blancos.py public/tomas/toma.mp4 [--cuadros 8] [--zona 40,500,210,200 ...]
"""
import argparse
import json
import subprocess
import sys

import numpy as np

LUMA = np.array([0.2126, 0.7152, 0.0722])


def info(video):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=width,height:format=duration", "-of", "json", video],
                         capture_output=True, text=True, check=True).stdout
    d = json.loads(out)
    return d["streams"][0]["width"], d["streams"][0]["height"], float(d["format"]["duration"])


def cuadro(video, t, w, h):
    crudo = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", video, "-frames:v", "1",
                            "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(crudo, np.uint8).reshape(h, w, 3).astype(np.float64)


def main():
    sys.stdout.reconfigure(encoding="utf-8")  # consola de Windows (cp1252) no imprime "−" ni "·"
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--cuadros", type=int, default=8)
    ap.add_argument("--zona", action="append", default=[], help="x,y,ancho,alto (se puede repetir)")
    a = ap.parse_args()

    w, h, dur = info(a.video)
    tiempos = [dur * (i + 0.5) / a.cuadros for i in range(a.cuadros)]
    muestras = []
    for t in tiempos:
        img = cuadro(a.video, t, w, h)
        if a.zona:
            for z in a.zona:
                x, y, zw, zh = (int(v) for v in z.split(","))
                muestras.append(img[y:y + zh, x:x + zw].reshape(-1, 3))
        else:
            px = img.reshape(-1, 3)
            px = px[px.max(axis=1) < 245]
            luma = px @ LUMA
            lo, hi = np.percentile(luma, [90, 99])
            muestras.append(px[(luma >= lo) & (luma <= hi)])
    blanco = np.concatenate(muestras).mean(axis=0)
    gris = blanco @ LUMA
    gain = gris / blanco
    print(f"referencia blanca ({'zonas' if a.zona else 'automática'}, {len(tiempos)} cuadros): "
          f"R {blanco[0]:.1f} · G {blanco[1]:.1f} · B {blanco[2]:.1f}")
    print(f"dominante: R−B {blanco[0] - blanco[2]:+.1f}, G−B {blanco[1] - blanco[2]:+.1f} (0 = neutro)")
    print(f"\nexport const COLOR_TOMA: Color = {{ gainR: {gain[0]:.3f}, gainG: {gain[1]:.3f}, gainB: {gain[2]:.3f}, saturacion: 1 }};")


if __name__ == "__main__":
    main()
