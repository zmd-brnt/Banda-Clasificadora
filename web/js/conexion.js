// Conexion compartida de las vistas: instantanea inicial, eventos en vivo y reintentos.
// La vista conserva su modelo; este modulo lo lee y lo reemplaza mediante leer() y fijar().
import { aplicarInstantanea, aplicarEvento, eventoLocal, reaplicarEventos } from "./estado.js";
import { obtenerEstado, escucharEventos } from "./api.js";

const TIMEOUT_ESTADO_MS = 4000;
const REINTENTO_MS = 2000;
const MAX_PENDIENTES = 200;

// alEvento(ev, antes): ya aplicado al modelo; antes es el estado previo.
// alCambiar(): cambio general (instantanea o conexion): la vista debe redibujar todo.
export function conectarPanel({ leer, fijar, alEvento, alCambiar }) {
  let pidiendo = false;
  let reintento = null;
  let epoca = 0;         // sube con cada reconexion: una instantanea pedida en otra epoca ya no vale
  let pendientes = [];   // eventos que llegan mientras no hay instantanea vigente

  function programarReintento() {
    clearTimeout(reintento);
    reintento = setTimeout(sincronizar, REINTENTO_MS);
  }

  async function sincronizar() {
    if (pidiendo) return;
    clearTimeout(reintento);
    pidiendo = true;
    const miEpoca = epoca;
    let obsoleta = false;
    try {
      const inst = await obtenerEstado(TIMEOUT_ESTADO_MS);
      if (miEpoca !== epoca) { obsoleta = true; return; }   // tomada antes de la ultima reconexion
      const base = aplicarInstantanea(leer(), inst, Date.now());
      fijar(reaplicarEventos(base, inst, pendientes));
      pendientes = [];
    } catch {
      if (miEpoca !== epoca) { obsoleta = true; return; }
      // Sin respuesta: el modelo queda marcado como no sincronizado (la vista lo atenua)
      // y se reintenta mientras la conexion siga abierta.
      fijar({ ...leer(), sincronizado: false });
      if (leer().conectado) programarReintento();
    } finally {
      pidiendo = false;
      alCambiar();
      if (obsoleta && leer().conectado) sincronizar();
    }
  }

  return escucharEventos(
    (ev) => {
      if (!leer().sincronizado) {   // sin instantanea vigente: se guarda para reaplicarlo despues de ella
        pendientes.push({ ev, llegada: Date.now() });
        if (pendientes.length > MAX_PENDIENTES) pendientes.shift();
        return;
      }
      const antes = leer().estado;
      fijar(aplicarEvento(leer(), eventoLocal(ev, Date.now())));
      alEvento(ev, antes);
    },
    (conectado) => {
      epoca++;
      pendientes = [];
      clearTimeout(reintento);
      fijar({ ...leer(), conectado, sincronizado: false });
      alCambiar();
      if (conectado) sincronizar();
    },
  );
}
