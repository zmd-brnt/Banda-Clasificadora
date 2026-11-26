// Vista de presentacion: refleja la banda en tiempo real y nunca muestra datos viejos como actuales.
import { ESTADOS, CICLO, CATEGORIA, siguiente } from "./textos.js";
import { crearModelo, aplicarInstantanea, aplicarEvento, tiempoEnEstado, casiLleno } from "./estado.js";
import { obtenerEstado, escucharEventos } from "./api.js";
import { crearEscena, bandaEnMarcha } from "./escena.js";

const TIMEOUT_ESTADO_MS = 4000;
const REINTENTO_MS = 2000;
const CASOS_ESPECIALES = ["PAUSA_CONTENEDOR", "ERROR", "EMERGENCIA"];
const CHECK = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.5l2.6 2.6L10 3.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

let modelo = crearModelo();
const escena = crearEscena($("escena"));

// ---- textos de pieza ----
function nombrePieza(p) {
  if (p.motivo === "SIN_LECTURA") return "Sin lectura";
  if (p.motivo === "NO_REGISTRADA") return "Sin registro";
  return p.nombre || "Sin registro";
}
const etiquetaCategoria = (c) => CATEGORIA[c] || "";
const hora = (ms) => (ms == null ? "" : new Date(ms).toLocaleTimeString("es", { hour12: false }));

// ---- render por partes ----
function renderCabecera() {
  const vivo = modelo.conectado && modelo.enlaceOk;
  $("raiz").classList.toggle("sin-enlace", !vivo);
  $("banner").hidden = vivo;
  $("punto-enlace").className = vivo ? "" : "mal";
  $("txt-enlace").textContent = `Enlace con ESP32: ${vivo ? "activo" : "caído"}`;
  const marcha = vivo && bandaEnMarcha(modelo.estado);
  $("punto-banda").className = marcha ? "" : "neutro";
  $("txt-banda").textContent = marcha ? "Banda en marcha" : "Banda detenida";
}

function renderEstado() {
  const def = ESTADOS[modelo.estado];
  $("est-nombre").textContent = def ? def.nombre : (modelo.estado ? modelo.estado : "Sin datos");
  $("est-frase").textContent = def ? def.frase : "";
  const sig = siguiente(modelo.estado);
  $("est-sig").textContent = sig ? ESTADOS[sig].nombre : "-";
  const i = CICLO.indexOf(modelo.estado);
  $("est-paso").textContent = i >= 0 ? `Paso ${i + 1} de ${CICLO.length} del ciclo` : "Fuera del ciclo normal";
  $("est-seg").innerHTML = CICLO.map((_, k) => `<b class="${k < i ? "d" : k === i ? "n" : ""}"></b>`).join("");
  renderTiempo();
}

function renderTiempo() {
  const s = modelo.conectado && modelo.enlaceOk ? tiempoEnEstado(modelo, Date.now()) : null;
  $("est-tiempo").textContent = s == null ? "-" : `${s.toFixed(1)} s`;
}

function renderPieza() {
  const p = modelo.piezaActual;
  if (!p && modelo.estado === "LECTURA_NFC") {
    $("pieza-actual").innerHTML = '<div class="pr-vacio">Leyendo etiqueta…</div>';
  } else if (!p) {
    $("pieza-actual").innerHTML = '<div class="pr-big">Sin pieza</div><div class="pr-vacio">Sin pieza en proceso. Aparecerá cuando el lector detecte una.</div>';
  } else {
    const cat = etiquetaCategoria(p.categoria);
    $("pieza-actual").innerHTML =
      `<div class="pr-big">${esc(nombrePieza(p))}</div>`
      + `<div class="pr-kv">UID <b>${esc(p.uid || "Sin UID")}</b></div>`
      + `<div class="pr-kv">Categoría ${cat ? `<span class="pr-cat">${esc(p.categoria === "R" ? "Rechazo" : p.categoria)}</span>` : "<b>Sin definir</b>"}</div>`;
  }
  const ult = modelo.piezas.slice(0, 3);
  $("ultimas").innerHTML = ult.length
    ? ult.map((q) => `<div class="fila"><span>${esc(nombrePieza(q))}</span><span>${esc(hora(q.ts))}</span>`
      + `<em>Categoría <b>${esc(q.categoria === "R" ? "Rechazo" : q.categoria || "-")}</b></em></div>`).join("")
    : '<div class="nada">Aún no hay piezas</div>';
}

function renderContenedores() {
  for (const k of ["A", "B", "R"]) {
    const c = modelo.contenedores[k] || { contenido: 0, capacidad: 0 };
    const pct = c.capacidad > 0 ? Math.min(100, (c.contenido / c.capacidad) * 100) : 0;
    const nombre = k === "R" ? "Rechazo" : `Contenedor ${k}`;
    const col = document.querySelector(`.pr-col[data-bin="${k}"]`);
    col.classList.toggle("lleno", casiLleno(c) && c.contenido >= c.capacidad);
    col.innerHTML = `<div class="pr-nr"><div class="pr-num">${c.contenido}</div>`
      + `<div class="pr-nl">${nombre}<span>de ${c.capacidad}</span></div></div>`
      + `<div class="pr-line"><b style="width:${pct}%"></b><u></u></div>`;
  }
}

function renderPista() {
  const i = CICLO.indexOf(modelo.estado);
  const ciclo = CICLO.map((e, k) => {
    const n = ESTADOS[e].nombre;
    const unir = k < CICLO.length - 1 ? `<span class="pr-cn ${k < i ? "" : "n"}"></span>` : "";
    if (k === i) return `<div class="pr-st on">${esc(n)}</div>${unir}`;
    if (k < i) return `<div class="pr-st d">${CHECK}${esc(n)}</div>${unir}`;
    return `<div class="pr-st n">${esc(n)}</div>${unir}`;
  }).join("");
  const casos = CASOS_ESPECIALES.map((e) => {
    const cls = e === "PAUSA_CONTENEDOR" ? "xw" : "xe";
    return `<div class="pr-st ${cls}${modelo.estado === e ? " act" : ""}"><i></i>${esc(ESTADOS[e].nombre)}</div>`;
  }).join('<span class="pr-cn x"></span>');
  $("pista").innerHTML = `<div class="pr-grp"><div class="pr-gl">Ciclo normal</div><div class="pr-row">${ciclo}</div></div>`
    + `<div class="pr-grp pr-ex"><div class="pr-gl">Casos especiales</div><div class="pr-row">${casos}</div></div>`;
}

function renderEscena() {
  escena.actualizar({
    estado: modelo.estado,
    categoriaPieza: modelo.piezaActual?.categoria ?? null,
    contenedores: modelo.contenedores,
    enMarcha: modelo.conectado && modelo.enlaceOk && bandaEnMarcha(modelo.estado),
  });
}

function renderTodo() {
  renderCabecera(); renderEstado(); renderPieza(); renderContenedores(); renderPista(); renderEscena();
}

// ---- datos ----
let pidiendo = false;
async function sincronizar() {
  if (pidiendo) return;
  pidiendo = true;
  try {
    const inst = await obtenerEstado(TIMEOUT_ESTADO_MS);
    modelo = aplicarInstantanea(modelo, inst, Date.now());
  } catch {
    // Sin respuesta: se conserva el modelo, pero la vista queda marcada sin enlace
    // y se reintenta mientras la conexion siga abierta.
    modelo = { ...modelo, enlaceOk: false };
    if (modelo.conectado) setTimeout(sincronizar, REINTENTO_MS);
  } finally {
    pidiendo = false;
    renderTodo();
  }
}

escucharEventos(
  (ev) => {
    const antes = modelo.estado;
    modelo = aplicarEvento(modelo, ev);
    // El reloj de la Pi puede diferir del navegador: el cambio acaba de ocurrir, se mide desde ahora.
    if (ev.tipo === "ESTADO") modelo = { ...modelo, estadoDesde: Date.now() };
    if (ev.tipo === "ESTADO" || ev.tipo === "ENLACE") renderTodo();
    else if (ev.tipo === "LECTURA" || ev.tipo === "PIEZA") { renderPieza(); renderEscena(); }
    else if (ev.tipo === "CONTENEDORES") { renderContenedores(); renderEscena(); }
    if (antes !== modelo.estado) renderTiempo();
  },
  (conectado) => {
    modelo = { ...modelo, conectado };
    renderTodo();
    if (conectado) sincronizar();
  },
);

setInterval(renderTiempo, 200);
renderTodo();
