// Modelo del panel en el navegador. Funciones puras: no tocan el DOM.

const MAX_PIEZAS = 50;
const ESTADOS_SIN_PIEZA = ["ESPERA", "PAUSA", "ERROR", "EMERGENCIA"];

export function crearModelo() {
  return {
    conectado: false, enlaceOk: false, sincronizado: false, estado: null, estadoDesde: null, piezaActual: null,
    contenedores: { A: { contenido: 0, capacidad: 0 }, B: { contenido: 0, capacidad: 0 }, R: { contenido: 0, capacidad: 0 } },
    piezas: [], alertas: [], etiquetas: [],
  };
}

// Copia del registro con su ts (reloj de la Pi) pasado al reloj local.
function aLocal(r, offset) {
  return r && r.ts != null ? { ...r, ts: r.ts - offset } : r;
}

// Hay datos actuales solo con servidor alcanzable, enlace con el ESP32 y una instantanea exitosa.
export function enVivo(modelo) {
  return !!(modelo.conectado && modelo.enlaceOk && modelo.sincronizado);
}

// Eventos recibidos mientras la instantanea estaba en camino: [{ev, llegada}] con ev tal como lo envio la Pi.
// Se reaplican sobre la instantanea solo si son posteriores a ella (servidor_ahora, mismo reloj que ev.ts),
// sin duplicar piezas ni alertas que la instantanea ya trae. El ts de los eventos pasa al reloj local (llegada).
export function reaplicarEventos(modelo, inst, pendientes) {
  let m = modelo;
  for (const { ev, llegada } of pendientes) {
    if (inst.servidor_ahora != null && (ev.ts ?? ev.desde) != null && (ev.ts ?? ev.desde) < inst.servidor_ahora) continue;
    if (ev.tipo === "PIEZA" && m.piezas.some((p) => p.seq === ev.seq && p.epoca === ev.epoca)) continue;
    if (ev.tipo === "ALERTA" && m.alertas.some((a) => a.id === ev.id)) continue;
    m = aplicarEvento(m, eventoLocal(ev, llegada));
  }
  return m;
}

// Evento en vivo con las marcas de tiempo en el reloj del navegador (el de la Pi puede no tener RTC).
export function eventoLocal(ev, llegada) {
  if (ev.tipo === "ESTADO") return { ...ev, desde: llegada, ts: llegada };
  if (ev.tipo === "PIEZA" || ev.tipo === "ALERTA" || ev.tipo === "LECTURA") return { ...ev, ts: llegada };
  return ev;
}

// La instantanea reemplaza todo. Sus piezas vienen ascendentes; el modelo las guarda las mas nuevas primero.
// ahoraLocal (ms): reloj del navegador al recibir la instantanea. estado_desde viene del reloj de la Pi,
// que puede estar desfasado: se convierte al reloj local con offset = servidor_ahora - ahoraLocal.
export function aplicarInstantanea(modelo, inst, ahoraLocal = Date.now()) {
  const nuevo = crearModelo();
  const offset = inst.servidor_ahora != null ? inst.servidor_ahora - ahoraLocal : 0;
  return {
    ...nuevo,
    conectado: modelo.conectado,
    sincronizado: true,
    enlaceOk: !!inst.enlace_ok,
    estado: inst.estado ?? null,
    estadoDesde: inst.estado_desde != null ? inst.estado_desde - offset : null,
    piezaActual: inst.pieza_actual ? aLocal(inst.pieza_actual, offset) : null,
    contenedores: { ...nuevo.contenedores, ...(inst.contenedores || {}) },
    piezas: [...(inst.piezas || [])].reverse().slice(0, MAX_PIEZAS).map((x) => aLocal(x, offset)),
    alertas: (inst.alertas || []).map((x) => aLocal(x, offset)),
    etiquetas: [...(inst.etiquetas || [])],
  };
}

export function aplicarEvento(modelo, ev) {
  switch (ev.tipo) {
    case "ESTADO":
      return {
        ...modelo, estado: ev.estado, estadoDesde: ev.desde ?? ev.ts ?? null,
        piezaActual: ESTADOS_SIN_PIEZA.includes(ev.estado) ? null : modelo.piezaActual,
      };
    case "LECTURA": {
      const { tipo, ...pieza } = ev;
      return { ...modelo, piezaActual: pieza };
    }
    case "PIEZA": {
      const { tipo, ...pieza } = ev;
      const pa = modelo.piezaActual;
      const limpia = pa && !ev.reenvio && (ev.uid == null || pa.uid === ev.uid);
      return {
        ...modelo,
        piezaActual: limpia ? null : pa,
        piezas: [pieza, ...modelo.piezas].slice(0, MAX_PIEZAS),
      };
    }
    case "CONTENEDORES":
      return { ...modelo, contenedores: { ...modelo.contenedores, ...ev.contenedores } };
    case "ALERTA": {
      const { tipo, ...alerta } = ev;
      return { ...modelo, alertas: [alerta, ...modelo.alertas] };
    }
    case "ENLACE":
      return { ...modelo, enlaceOk: !!ev.ok };
    case "ETIQUETAS":
      return { ...modelo, etiquetas: [...ev.etiquetas] };
    case "LATIDO":
    default:
      return modelo;
  }
}

// Segundos en el estado actual; null si no se conoce desde cuando.
export function tiempoEnEstado(modelo, ahoraMs) {
  if (modelo.estadoDesde == null) return null;
  return Math.max(0, (ahoraMs - modelo.estadoDesde) / 1000);
}

export function contenedorLleno(modelo) {
  for (const k of ["A", "B", "R"]) {
    const c = modelo.contenedores[k];
    if (c && c.capacidad > 0 && c.contenido >= c.capacidad) return k;
  }
  return null;
}

export function casiLleno(cont) {
  return !!cont && cont.capacidad > 0 && cont.contenido / cont.capacidad >= 0.8;
}
