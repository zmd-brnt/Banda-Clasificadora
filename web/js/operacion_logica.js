// Decisiones de la vista de operacion. Funciones puras: no tocan el DOM.
import { contenedorLleno } from "./estado.js";
import { CATEGORIA } from "./textos.js";

export const CAPACIDAD_MIN = 1;
export const CAPACIDAD_MAX = 999;

// Texto del boton de vaciado con el nombre de la categoria («Vaciar Rechazo», «Vaciar Contenedor A»).
export const textoVaciar = (cat) => `Vaciar ${CATEGORIA[cat] || cat}`;

// Valida el texto de capacidad: devuelve {ok, valor} o {ok:false, mensaje}.
export function validarCapacidad(texto) {
  const t = String(texto ?? "").trim();
  const n = Number(t);
  if (t === "" || !Number.isInteger(n) || n < CAPACIDAD_MIN || n > CAPACIDAD_MAX) {
    return { ok: false, mensaje: `La capacidad debe ser un número entero entre ${CAPACIDAD_MIN} y ${CAPACIDAD_MAX}` };
  }
  return { ok: true, valor: n };
}


// Boton principal segun el estado de la banda.
// accion: "VACIADO" | "ARRANCAR" | "RESTABLECER" | null (deshabilitado).
// Tanto ARRANCAR como RESTABLECER envian el comando RESTABLECER al ESP32.
export function botonPrincipal(modelo) {
  const lleno = contenedorLleno(modelo);
  if (lleno) return { accion: "VACIADO", categoria: lleno, texto: textoVaciar(lleno) };
  if (modelo.estado === "PAUSA") return { accion: "ARRANCAR", categoria: null, texto: "Arrancar" };
  if (modelo.estado === "ERROR" || modelo.estado === "EMERGENCIA") {
    return { accion: "RESTABLECER", categoria: null, texto: "Restablecer" };
  }
  return { accion: null, categoria: null, texto: "En marcha" };
}

// Razon visible cuando los botones que escriben al ESP32 estan deshabilitados; null si se pueden usar.
export function razonSinEnlace(modelo) {
  if (!modelo.conectado) return "Sin conexión con el servidor de la banda.";
  if (!modelo.sincronizado) return "Esperando datos actuales de la banda.";
  if (!modelo.enlaceOk) return "El enlace con el ESP32 está caído.";
  return null;
}

// Alerta RESTABLECER_RECHAZADO mas reciente no reconocida y posterior a descartadaId; null si no hay.
export function rechazoVigente(modelo, descartadaId = 0) {
  const a = modelo.alertas.filter((x) => x.codigo === "RESTABLECER_RECHAZADO" && !x.reconocida
    && (x.id == null || x.id > descartadaId));
  if (!a.length) return null;
  return a.reduce((m, x) => ((x.id ?? 0) >= (m.id ?? 0) ? x : m));
}

// Mensajes de confirmacion con el mismo verbo del boton.
export const CONFIRMACION = {
  ARRANCAR: "Arranque enviado",
  RESTABLECER: "Restablecimiento enviado",
  PARO: "Paro de emergencia enviado",
  vaciado: (cat) => `${CATEGORIA[cat] || cat} vaciado`,
  capacidad: (cat, n) => `Capacidad de ${CATEGORIA[cat] || cat} cambiada a ${n}`,
  etiquetaRegistrada: (nombre) => `Etiqueta «${nombre}» registrada`,
  etiquetaEliminada: "Etiqueta eliminada",
  alertasReconocidas: "Alertas reconocidas",
};

export function marcarReconocidas(modelo) {
  return { ...modelo, alertas: modelo.alertas.map((a) => ({ ...a, reconocida: true })) };
}
