// Escena 3D simetrica del panel. Las funciones puras no tocan el DOM; el DOM vive en crearEscena.
import * as G from "./escena_geometria.js";

const MAX_CUBOS = G.CONTENEDORES.A.cubos.length;
const ESTADOS_MARCHA = ["ESPERA", "LIBERA_INSPECCION", "CONFIRMA_SALIDA", "RETORNO"];
const ESTADOS_CLASIFICAN = ["CLASIFICANDO", "LIBERA_INSPECCION", "CONFIRMA_SALIDA"];

// Donde se dibuja la pieza: "oculta", "lector" o "compuerta".
export function posicionPieza(estado) {
  if (estado === "LECTURA_NFC" || estado === "CLASIFICANDO") return "lector";
  if (estado === "LIBERA_INSPECCION" || estado === "CONFIRMA_SALIDA") return "compuerta";
  return "oculta";
}

// Hacia donde apuntan las aletas: "centro", "A" o "B". El rechazo (R) deja pasar por el centro.
export function anguloAletas(estado, categoria) {
  if (ESTADOS_CLASIFICAN.includes(estado) && (categoria === "A" || categoria === "B")) return categoria;
  return "centro";
}

export function cubosVisibles(contenido, capacidad) {
  return Math.max(0, Math.min(contenido ?? 0, capacidad ?? 0));
}

export function bandaEnMarcha(estado) {
  return ESTADOS_MARCHA.includes(estado);
}

const NS = "http://www.w3.org/2000/svg";

function htmlContenedor(k) {
  const b = G.CONTENEDORES[k];
  const cubos = b.cubos.map(([i, s]) => `<g class="esc-cubo" data-i="${i}">${s}</g>`).join("");
  return `<g class="esc-bin" data-bin="${k}">${b.atras}${cubos}${b.delante}</g>`;
}

function htmlEscena() {
  const aletas = Object.entries(G.ALETAS).map(([pose, s]) => `<g class="esc-aletas" data-pose="${pose}">${s}</g>`).join("");
  return `<defs>${G.DEFS}</defs>${G.ATRAS}`
    + `<g class="esc-pieza" data-donde="lector">${G.PIEZA_LECTOR}</g>`
    + `<g class="esc-pieza" data-donde="compuerta">${G.PIEZA_COMPUERTA}</g>`
    + `<g class="esc-cono">${G.CONO}</g>${G.ARCO}${aletas}`
    + G.ORDEN_CONTENEDORES.map(htmlContenedor).join("");
}

// svgContenedor: un <svg> existente o cualquier elemento al que se le agrega uno.
export function crearEscena(svgContenedor) {
  let svg = svgContenedor;
  if (!svg.namespaceURI || svg.localName !== "svg") {
    svg = document.createElementNS(NS, "svg");
    svgContenedor.appendChild(svg);
  }
  svg.setAttribute("viewBox", G.VIEWBOX);
  svg.setAttribute("class", "esc-svg");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = htmlEscena();

  const cubos = {};
  for (const k of G.ORDEN_CONTENEDORES) cubos[k] = [...svg.querySelectorAll(`.esc-bin[data-bin="${k}"] .esc-cubo`)];

  function actualizar(vista) {
    const estado = vista.estado ?? null;
    const cat = vista.categoriaPieza ?? null;
    const marcha = vista.enMarcha ?? bandaEnMarcha(estado);
    const pos = posicionPieza(estado);
    svg.dataset.estado = estado ?? "";
    svg.dataset.pieza = pos;
    svg.dataset.aletas = anguloAletas(estado, cat);
    svg.dataset.marcha = marcha ? "si" : "no";
    const conts = vista.contenedores || {};
    for (const k of G.ORDEN_CONTENEDORES) {
      const c = conts[k] || { contenido: 0, capacidad: 0 };
      const n = cubosVisibles(c.contenido, c.capacidad);
      cubos[k].forEach((el, i) => el.classList.toggle("esc-oculto", i >= n));
    }
  }

  return { actualizar };
}
