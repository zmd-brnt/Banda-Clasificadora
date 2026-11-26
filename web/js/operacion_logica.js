// Decisiones de la vista de operacion. Funciones puras: no tocan el DOM.
import { contenedorLleno } from "./estado.js";

// Boton principal segun el estado de la banda.
// accion: "VACIADO" | "ARRANCAR" | "RESTABLECER" | null (deshabilitado).
// Tanto ARRANCAR como RESTABLECER envian el comando RESTABLECER al ESP32.
export function botonPrincipal(modelo) {
  const lleno = contenedorLleno(modelo);
  if (lleno) return { accion: "VACIADO", categoria: lleno, texto: `Vaciar contenedor ${lleno}` };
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
  vaciado: (cat) => `Contenedor ${cat} vaciado`,
  capacidad: (cat, n) => `Capacidad del contenedor ${cat} cambiada a ${n}`,
  etiquetaRegistrada: (nombre) => `Etiqueta «${nombre}» registrada`,
  etiquetaEliminada: "Etiqueta eliminada",
  alertasReconocidas: "Alertas reconocidas",
};

export function marcarReconocidas(modelo) {
  return { ...modelo, alertas: modelo.alertas.map((a) => ({ ...a, reconocida: true })) };
}
