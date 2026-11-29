// "Videos listos": la cola de videos terminados que faltan subir a las redes.
//
// Cada video renderizado (el final ya esta en transferencias/) entra aca con
// el texto para TikTok, YouTube e Instagram (uno solo para las tres). La idea
// es acumular varios y subirlos cuando haya tiempo, no uno por dia. Al
// subirlo se marca "listo" y sale de la lista; el archivo NO se toca.
//
// Se guarda en datos/videos-listos.json (datos/ esta en .gitignore: el repo es
// publico y esto es contenido de cada uno).
import crypto from "crypto";
import express from "express";
import fs from "fs";
import path from "path";

function leer(archivo) {
  try {
    const lista = JSON.parse(fs.readFileSync(archivo, "utf8"));
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

// Escribe a un temporal y renombra: un corte a mitad no deja el JSON roto.
function guardar(archivo, lista) {
  const tmp = `${archivo}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(lista, null, 2));
  fs.renameSync(tmp, archivo);
}

export function montarVideosListos(app, { datos, transferencias, log = () => {} }) {
  fs.mkdirSync(datos, { recursive: true });
  const archivo = path.join(datos, "videos-listos.json");

  // Los que faltan subir, el mas viejo primero (es el orden en que se suben).
  app.get("/api/videos-listos", (req, res) => {
    const pendientes = leer(archivo)
      .filter((v) => !v.publicado)
      .sort((a, b) => a.creado - b.creado)
      .map((v) => ({
        ...v,
        existe: fs.existsSync(path.join(transferencias, path.basename(v.archivo))),
      }));
    res.json(pendientes);
  });

  // Lo usan los agentes al terminar un render: { titulo, archivo, texto, tab? }.
  // "archivo" es el nombre dentro de transferencias/; "tab", la URL de la tab
  // publicada (TabStage) si se tiene. El texto lleva siempre una linea que
  // empieza con 🎼: la URL de la tab, o "pide la tab / ask for tabs".
  app.post("/api/videos-listos", express.json({ limit: "256kb" }), (req, res) => {
    const { titulo, archivo: video, texto, tab } = req.body || {};
    if (typeof titulo !== "string" || !titulo.trim()) return res.status(400).json({ error: "falta el titulo" });
    if (typeof video !== "string" || !video.trim()) return res.status(400).json({ error: "falta el archivo" });
    const nombre = path.basename(video.trim());
    if (!fs.existsSync(path.join(transferencias, nombre))) {
      return res.status(400).json({ error: `no esta en transferencias: ${nombre}` });
    }
    const lista = leer(archivo);
    // El mismo archivo otra vez (un re-render) actualiza la entrada pendiente.
    const previo = lista.find((v) => v.archivo === nombre && !v.publicado);
    const entrada = previo || { id: crypto.randomUUID(), creado: Date.now(), publicado: null };
    Object.assign(entrada, { titulo: titulo.trim(), archivo: nombre, texto: String(texto || "") });
    if (typeof tab === "string") entrada.tab = tab.trim();
    if (!previo) lista.push(entrada);
    guardar(archivo, lista);
    log("videos-listos", previo ? "actualizado" : "agregado", nombre);
    res.json(entrada);
  });

  // Editar el texto desde la pagina.
  app.patch("/api/videos-listos/:id", express.json({ limit: "256kb" }), (req, res) => {
    const lista = leer(archivo);
    const v = lista.find((x) => x.id === req.params.id);
    if (!v) return res.status(404).json({ error: "no existe" });
    if (typeof req.body?.texto === "string") v.texto = req.body.texto;
    if (typeof req.body?.tab === "string") v.tab = req.body.tab.trim();
    if (typeof req.body?.titulo === "string" && req.body.titulo.trim()) v.titulo = req.body.titulo.trim();
    guardar(archivo, lista);
    res.json(v);
  });

  // Ya se subio: sale de la lista. Queda en el JSON con la fecha, por historial.
  app.post("/api/videos-listos/:id/listo", (req, res) => {
    const lista = leer(archivo);
    const v = lista.find((x) => x.id === req.params.id);
    if (!v) return res.status(404).json({ error: "no existe" });
    v.publicado = Date.now();
    guardar(archivo, lista);
    log("videos-listos", "publicado", v.archivo);
    res.json(v);
  });
}
