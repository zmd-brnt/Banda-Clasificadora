// Vista de operacion: controla la banda real desde un celular o laptop de la misma red.
import { ESTADOS, CATEGORIA } from "./textos.js";
import { crearModelo, casiLleno } from "./estado.js";
import { conectarPanel } from "./conexion.js";
import { enviarComando, registrarEtiqueta, borrarEtiqueta, reconocerAlerta } from "./api.js";
import { botonPrincipal, razonSinEnlace, rechazoVigente, CONFIRMACION, marcarReconocidas } from "./operacion_logica.js";

const $ = (id) => document.getElementById(id);
const NOMBRE_CAT = { ...CATEGORIA };
const hora = (ms) => (ms == null ? "" : new Date(ms).toLocaleTimeString("es", { hour12: false }));
const NIVELES = { critico: "Crítica", advertencia: "Advertencia", info: "Información" };

let modelo = crearModelo();
let rechazoDescartado = 0;       // id de la ultima alerta RESTABLECER_RECHAZADO ya atendida
const capacidadSucia = new Set();  // categorias cuyo campo de capacidad el usuario esta editando

// Todo se construye con textContent: nunca se inserta texto del servidor como HTML.
function el(tag, props = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "clase") e.className = v;
    else if (k === "texto") e.textContent = v;
    else if (k in e && k !== "dataset") e[k] = v;
    else e.setAttribute(k, v);
  }
  for (const h of hijos) if (h != null) e.append(h);
  return e;
}

// ---- avisos y confirmacion ----
let relojToast = null;
function avisar(texto, error = false) {
  const t = $("toast");
  t.textContent = texto;
  t.classList.toggle("error", error);
  t.classList.add("visible");
  clearTimeout(relojToast);
  relojToast = setTimeout(() => t.classList.remove("visible"), 4500);
}

function confirmar(titulo, texto, botonOk) {
  const d = $("dialogo");
  $("dlg-titulo").textContent = titulo;
  $("dlg-texto").textContent = texto;
  $("dlg-ok").textContent = botonOk;
  return new Promise((resolver) => {
    d.addEventListener("close", () => resolver(d.returnValue === "confirmar"), { once: true });
    d.returnValue = "cancelar";
    d.showModal();
  });
}

// Envia un comando y avisa con el verbo de la accion; la excepcion es un fallo real del servidor.
async function ejecutar(promesa, exito) {
  const r = await promesa;
  if (r.ok) {
    // el servidor advierte si el enlace esta caido ("enviado, pero ...")
    avisar(/pero/.test(r.mensaje) ? `${exito}. ${r.mensaje}` : exito);
  } else {
    avisar(`No se pudo: ${r.mensaje}`, true);
  }
  return r;
}

// ---- render ----
function renderCabecera() {
  const vivo = modelo.conectado && modelo.enlaceOk;
  const def = ESTADOS[modelo.estado];
  $("txt-estado").textContent = `Estado: ${def ? def.nombre : "sin datos"}`;
  $("punto-estado").className = !modelo.estado ? "neutro" : def?.tipo === "error" ? "mal" : def?.tipo === "espera" ? "aviso" : "";
  $("punto-enlace").className = vivo ? "" : "mal";
  $("txt-enlace").textContent = `Enlace con ESP32: ${vivo ? "activo" : "caído"}`;
  $("frase-estado").textContent = def ? def.frase : "";
}

function renderControles() {
  const razon = razonSinEnlace(modelo);
  const b = botonPrincipal(modelo);
  const btn = $("btn-principal");
  btn.textContent = b.texto;
  btn.disabled = !b.accion || !!razon;
  $("razon").hidden = !razon;
  $("razon").textContent = razon ? `${razon} Los botones que envían órdenes a la banda están desactivados.` : "";
  const rech = rechazoVigente(modelo, rechazoDescartado);
  $("rechazo").hidden = !rech;
  $("rechazo").textContent = rech ? rech.mensaje : "";
  // El paro es el unico comando que debe poder intentarse siempre; aun asi se avisa si el enlace esta caido.
  $("btn-paro").disabled = !!razon;
}

function filaContenedor(k) {
  const nombre = el("span", { clase: "op-cont-nom" });
  const n = el("span", { clase: "op-cont-n" });
  const lleno = el("b");
  const barra = el("div", { clase: "op-barra-llenado" }, lleno);
  const campo = el("input", { type: "number", min: "1", max: "255", inputMode: "numeric", id: `cap-${k}` });
  campo.setAttribute("aria-describedby", `cap-nom-${k}`);
  campo.addEventListener("input", () => capacidadSucia.add(k));
  const vaciar = el("button", { type: "button", clase: "op-btn op-sec", id: `vaciar-${k}` });
  const cambiar = el("button", { type: "button", clase: "op-btn op-sec", id: `capbtn-${k}`, texto: "Cambiar capacidad" });
  vaciar.addEventListener("click", async () => {
    const r = await ejecutar(enviarComando("VACIADO", { categoria: k }), CONFIRMACION.vaciado(k));
    if (r.ok) rechazoDescartado = Math.max(rechazoDescartado, ...modelo.alertas.map((a) => a.id ?? 0));
  });
  cambiar.addEventListener("click", async () => {
    const cap = Number(campo.value);
    if (!Number.isInteger(cap) || cap < 1) { avisar("La capacidad debe ser un número entero mayor que 0", true); return; }
    const r = await ejecutar(enviarComando("CAPACIDAD", { categoria: k, capacidad: cap }), CONFIRMACION.capacidad(k, cap));
    if (r.ok) capacidadSucia.delete(k);
  });
  const li = el("li", { clase: "op-cont", "data-bin": k },
    el("div", { clase: "op-cont-cab" }, nombre, n), barra,
    el("div", { clase: "op-cont-acc" },
      el("label", {}, el("span", { id: `cap-nom-${k}`, texto: "Capacidad" }), campo), cambiar, vaciar));
  li._partes = { nombre, n, lleno, campo, vaciar, cambiar };
  return li;
}

function crearContenedores() {
  const ul = $("contenedores");
  for (const k of ["A", "B", "R"]) ul.append(filaContenedor(k));
}

function renderContenedores() {
  const sinEnlace = !!razonSinEnlace(modelo);
  for (const li of $("contenedores").children) {
    const k = li.dataset.bin;
    const c = modelo.contenedores[k] || { contenido: 0, capacidad: 0 };
    const p = li._partes;
    const nombre = NOMBRE_CAT[k];
    p.nombre.textContent = nombre;
    p.n.textContent = String(c.contenido);
    p.n.append(el("small", { texto: ` de ${c.capacidad}` }));
    p.lleno.style.width = `${c.capacidad > 0 ? Math.min(100, (c.contenido / c.capacidad) * 100) : 0}%`;
    li.classList.toggle("casi", casiLleno(c));
    li.classList.toggle("lleno", c.capacidad > 0 && c.contenido >= c.capacidad);
    if (!capacidadSucia.has(k) && document.activeElement !== p.campo) p.campo.value = c.capacidad || "";
    p.vaciar.textContent = `Vaciar contenedor ${k}`;
    p.vaciar.disabled = sinEnlace;
    p.cambiar.disabled = sinEnlace;
    p.vaciar.setAttribute("aria-label", k === "R" ? "Vaciar contenedor R (rechazo)" : `Vaciar contenedor ${k}`);
  }
}

function renderAlertas() {
  const ul = $("alertas");
  ul.replaceChildren();
  const lista = modelo.alertas.slice(0, 30);
  if (!lista.length) ul.append(el("li", { clase: "op-vacio", texto: "Sin alertas" }));
  for (const a of lista) {
    ul.append(el("li", { clase: `${a.nivel || "info"}${a.reconocida ? " vista" : ""}` },
      el("span", { clase: "nivel", texto: `${NIVELES[a.nivel] || "Información"}${a.reconocida ? " (reconocida)" : ""}` }),
      el("span", { clase: "hora", texto: hora(a.ts) }),
      el("span", { clase: "msg", texto: a.mensaje || a.codigo || "" })));
  }
  $("btn-reconocer").disabled = !modelo.alertas.some((a) => !a.reconocida);
}

function renderEtiquetas() {
  const tb = $("tabla-etiquetas");
  tb.replaceChildren();
  if (!modelo.etiquetas.length) {
    tb.append(el("tr", {}, el("td", { colSpan: 4, clase: "op-vacio", texto: "Aún no hay etiquetas registradas" })));
  }
  for (const e of modelo.etiquetas) {
    const borrar = el("button", { type: "button", clase: "op-btn op-sec", texto: "Eliminar" });
    borrar.setAttribute("aria-label", `Eliminar etiqueta ${e.nombre}`);
    borrar.addEventListener("click", async () => {
      if (!(await confirmar("Eliminar etiqueta", `Se eliminará «${e.nombre}» (${e.uid}). Las piezas con esta etiqueta irán a rechazo.`, "Eliminar etiqueta"))) return;
      await ejecutar(borrarEtiqueta(e.uid), CONFIRMACION.etiquetaEliminada);
    });
    tb.append(el("tr", {},
      el("td", { clase: "uid", texto: e.uid }), el("td", { texto: e.nombre }),
      el("td", { texto: NOMBRE_CAT[e.categoria] || e.categoria }), el("td", {}, borrar)));
  }
}

function nombrePieza(p) {
  if (p.motivo === "SIN_LECTURA") return "Sin lectura";
  if (p.motivo === "NO_REGISTRADA") return "Sin registro";
  return p.nombre || "Sin registro";
}

function renderHistorial() {
  const tb = $("tabla-piezas");
  tb.replaceChildren();
  if (!modelo.piezas.length) tb.append(el("tr", {}, el("td", { colSpan: 3, clase: "op-vacio", texto: "Aún no hay piezas" })));
  for (const p of modelo.piezas.slice(0, 20)) {
    tb.append(el("tr", {}, el("td", { texto: hora(p.ts) }), el("td", { texto: nombrePieza(p) }),
      el("td", { texto: NOMBRE_CAT[p.categoria] || p.categoria || "-" })));
  }
}

function renderUltimaLectura() {
  const uid = modelo.piezaActual?.uid;
  $("et-ultima").hidden = !uid || uid === "-";
}

function renderTodo() {
  renderCabecera(); renderControles(); renderContenedores(); renderAlertas();
  renderEtiquetas(); renderHistorial(); renderUltimaLectura();
}

// ---- acciones ----
$("btn-principal").addEventListener("click", async () => {
  const b = botonPrincipal(modelo);
  if (!b.accion) return;
  if (b.accion === "VACIADO") {
    await ejecutar(enviarComando("VACIADO", { categoria: b.categoria }), CONFIRMACION.vaciado(b.categoria));
    return;
  }
  const r = await ejecutar(enviarComando("RESTABLECER"), CONFIRMACION[b.accion]);
  if (r.ok) rechazoDescartado = Math.max(rechazoDescartado, ...modelo.alertas.map((a) => a.id ?? 0));
  renderControles();
});

$("btn-paro").addEventListener("click", async () => {
  if (!(await confirmar("¿Paro de emergencia?", "La banda se detendrá de inmediato. Después tendrás que restablecerla.", "Paro de emergencia"))) return;
  await ejecutar(enviarComando("PARO"), CONFIRMACION.PARO);
});

$("btn-reconocer").addEventListener("click", async () => {
  const r = await ejecutar(reconocerAlerta(), CONFIRMACION.alertasReconocidas);
  if (r.ok) { modelo = marcarReconocidas(modelo); renderAlertas(); renderControles(); }
});

$("form-etiqueta").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const nombre = $("et-nombre").value.trim();
  const r = await ejecutar(registrarEtiqueta($("et-uid").value, nombre, $("et-cat").value), CONFIRMACION.etiquetaRegistrada(nombre));
  if (r.ok) { $("et-uid").value = ""; $("et-nombre").value = ""; $("et-uid").focus(); }
});

$("et-ultima").addEventListener("click", () => {
  const uid = modelo.piezaActual?.uid;
  if (uid) { $("et-uid").value = uid; $("et-nombre").focus(); }
});

// ---- datos ----
crearContenedores();
conectarPanel({
  leer: () => modelo,
  fijar: (m) => { modelo = m; },
  alCambiar: renderTodo,
  alEvento: (ev) => {
    if (ev.tipo === "ESTADO") {
      // Un cambio de estado confirma o cierra el intento anterior: el aviso de rechazo ya no aplica.
      rechazoDescartado = Math.max(rechazoDescartado, ...modelo.alertas.map((a) => a.id ?? 0));
      renderCabecera(); renderControles(); renderContenedores();
    } else if (ev.tipo === "ENLACE") renderTodo();
    else if (ev.tipo === "CONTENEDORES") { renderContenedores(); renderControles(); }
    else if (ev.tipo === "ALERTA") { renderAlertas(); renderControles(); }
    else if (ev.tipo === "ETIQUETAS") renderEtiquetas();
    else if (ev.tipo === "PIEZA") renderHistorial();
    else if (ev.tipo === "LECTURA") renderUltimaLectura();
  },
});
renderTodo();
