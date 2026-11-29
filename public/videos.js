// Pagina "Videos listos": la cola de videos para subir a las redes.
// Ver videosListos.js para la API.

const lista = document.getElementById("lista");
const cuenta = document.getElementById("cuenta");

function fecha(ms) {
  return new Date(ms).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" });
}

async function copiar(texto) {
  // navigator.clipboard pide contexto seguro: aca es https, pero por si acaso.
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const t = document.createElement("textarea");
    t.value = texto;
    document.body.append(t);
    t.select();
    const ok = document.execCommand("copy");
    t.remove();
    return ok;
  }
}

// La linea de la tab en el texto: la URL si ya esta publicada, si no el pedido.
const PIDE_TAB = "🎼 Pide la tab en los comentarios · Ask for tabs 👇";
function lineaTab(url) {
  return url ? `🎼 Tab: ${url}` : PIDE_TAB;
}
// Reemplaza la linea que empieza con 🎼, o la pone antes de los hashtags.
function conLineaTab(texto, url) {
  const lineas = texto.split(/\r?\n/);
  const i = lineas.findIndex((l) => l.trim().startsWith("🎼"));
  if (i >= 0) lineas[i] = lineaTab(url);
  else {
    const h = lineas.findLastIndex((l) => l.trim().startsWith("#"));
    if (h >= 0) lineas.splice(h, 0, lineaTab(url), "");
    else lineas.push("", lineaTab(url));
  }
  return lineas.join(`
`);
}

function actualizarCuenta() {
  const n = lista.querySelectorAll(".video").length;
  cuenta.textContent = n ? `· ${n}` : "";
  if (!n) lista.innerHTML = '<div class="vacio">No hay videos esperando. 🎉</div>';
}

function tarjeta(v) {
  const el = document.createElement("div");
  el.className = "video";

  const src = `/transferencias/${encodeURIComponent(v.archivo)}`;
  const medio = v.existe
    ? Object.assign(document.createElement("video"), { src, controls: true, preload: "metadata", playsInline: true })
    : Object.assign(document.createElement("div"), {
        className: "falta",
        textContent: `No encuentro ${v.archivo} en transferencias`,
      });

  const lado = document.createElement("div");
  lado.className = "lado";

  const titulo = Object.assign(document.createElement("div"), { className: "titulo", textContent: v.titulo });
  const meta = Object.assign(document.createElement("div"), {
    className: "meta",
    textContent: `${v.archivo} · ${fecha(v.creado)}`,
  });
  const texto = Object.assign(document.createElement("textarea"), { value: v.texto, spellcheck: false });
  const tab = Object.assign(document.createElement("input"), {
    type: "url",
    className: "tab",
    placeholder: "URL de la tab (si ya está publicada)",
    value: v.tab || "",
  });
  const estado = Object.assign(document.createElement("div"), { className: "estado" });

  const decir = (msg) => {
    estado.textContent = msg;
    clearTimeout(decir.t);
    decir.t = setTimeout(() => (estado.textContent = ""), 2500);
  };

  // Lo editado se guarda solo, al dejar el cuadro.
  let guardado = v.texto;
  texto.addEventListener("blur", async () => {
    if (texto.value === guardado) return;
    const r = await fetch(`/api/videos-listos/${v.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ texto: texto.value }),
    });
    if (r.ok) {
      guardado = texto.value;
      decir("Texto guardado");
    } else decir("No se pudo guardar el texto");
  });

  // La URL de la tab cambia la linea 🎼 del texto, y se guardan las dos.
  let tabGuardada = v.tab || "";
  tab.addEventListener("change", async () => {
    const url = tab.value.trim();
    if (url === tabGuardada) return;
    texto.value = conLineaTab(texto.value, url);
    const r = await fetch(`/api/videos-listos/${v.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tab: url, texto: texto.value }),
    });
    if (r.ok) {
      tabGuardada = url;
      guardado = texto.value;
      decir(url ? "Tab agregada al texto" : "Sin URL: el texto pide la tab");
    } else decir("No se pudo guardar la tab");
  });

  const acciones = document.createElement("div");
  acciones.className = "acciones";

  const btnCopiar = Object.assign(document.createElement("button"), {
    className: "boton",
    textContent: "Copiar texto",
  });
  btnCopiar.addEventListener("click", async () => {
    decir((await copiar(texto.value)) ? "Copiado ✓" : "No se pudo copiar: seleccionalo a mano");
  });

  const btnBajar = Object.assign(document.createElement("a"), {
    className: "boton secundario",
    textContent: "Descargar video",
    href: src,
    download: v.archivo,
  });
  btnBajar.style.textAlign = "center";
  btnBajar.style.textDecoration = "none";
  if (!v.existe) btnBajar.style.display = "none";

  const btnListo = Object.assign(document.createElement("button"), {
    className: "boton listo",
    textContent: "✓ Listo",
  });
  btnListo.addEventListener("click", async () => {
    if (!confirm(`¿Seguro? "${v.titulo}" ya está subido a las redes y sale de la lista.`)) return;
    btnListo.disabled = true;
    const r = await fetch(`/api/videos-listos/${v.id}/listo`, { method: "POST" });
    if (!r.ok) {
      btnListo.disabled = false;
      decir("No se pudo marcar como listo");
      return;
    }
    el.remove();
    actualizarCuenta();
  });

  acciones.append(btnCopiar, btnBajar, btnListo);
  lado.append(titulo, meta, texto, tab, acciones, estado);
  el.append(medio, lado);
  return el;
}

async function cargar() {
  try {
    const r = await fetch("/api/videos-listos");
    const videos = await r.json();
    lista.replaceChildren(...videos.map(tarjeta));
  } catch {
    lista.innerHTML = '<div class="vacio">No se pudo cargar la lista.</div>';
    return;
  }
  actualizarCuenta();
}

cargar();
