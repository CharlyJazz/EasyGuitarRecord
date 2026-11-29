import React, { createContext, useContext, useId } from "react";
import { z } from "zod";

// Corrección de color de las TOMAS (no de los gráficos): la luz del estudio son bombitas incandescentes
// cálidas, así que la cámara graba todo amarillento (pared blanca medida: R 215 · G 196 · B 172).
// Es un Gain por canal, igual que las ruedas de DaVinci, más saturación. Se aplica con un filtro SVG
// (feColorMatrix en espacio sRGB, como el Gain sobre la señal ya codificada) y Chrome lo dibuja igual
// en el Studio y en el render.
//
// Los valores se MIDEN con tools/balance_blancos.py sobre la toma (no a ojo) y se pegan en COLOR_TOMA.
// En el Studio aparecen como controles (panel derecho → props → color) para probar en vivo; para que
// queden, pasarlos a COLOR_TOMA.

export const colorSchema = z.object({
  gainR: z.number().min(0.5).max(1.5),
  gainG: z.number().min(0.5).max(1.5),
  gainB: z.number().min(0.5).max(1.5),
  saturacion: z.number().min(0).max(2),
});
export type Color = z.infer<typeof colorSchema>;

export const SIN_CORRECCION: Color = { gainR: 1, gainG: 1, gainB: 1, saturacion: 1 };

// Medido con tools/balance_blancos.py (ver la skill color-luz-calida). Reemplazar en cada video.
export const COLOR_TOMA: Color = { gainR: 0.922, gainG: 1.012, gainB: 1.154, saturacion: 1 };

const Ctx = createContext<Color>(COLOR_TOMA);
export const ColorProvider: React.FC<{ color: Color; children: React.ReactNode }> = ({ color, children }) => (
  <Ctx.Provider value={color}>{children}</Ctx.Provider>
);

/** Devuelve [svg del filtro, estilo para el video]. Usar en todo <OffthreadVideo> de una toma. */
export const useColorToma = (): [React.ReactNode, React.CSSProperties] => {
  const c = useContext(Ctx);
  const id = `color-${useId().replace(/:/g, "")}`;
  const neutro = c.gainR === 1 && c.gainG === 1 && c.gainB === 1 && c.saturacion === 1;
  if (neutro) return [null, {}];
  const svg = (
    <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
      <filter id={id} colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values={`${c.gainR} 0 0 0 0  0 ${c.gainG} 0 0 0  0 0 ${c.gainB} 0 0  0 0 0 1 0`} />
        <feColorMatrix type="saturate" values={String(c.saturacion)} />
      </filter>
    </svg>
  );
  return [svg, { filter: `url(#${id})` }];
};
