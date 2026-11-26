// Conexion compartida de las vistas: instantanea inicial, eventos en vivo y reintentos.
// La vista conserva su modelo; este modulo lo lee y lo reemplaza mediante leer() y fijar().
import { aplicarInstantanea, aplicarEvento } from "./estado.js";
import { obtenerEstado, escucharEventos } from "./api.js";

const TIMEOUT_ESTADO_MS = 4000;
const REINTENTO_MS = 2000;

// alEvento(ev, antes): ya aplicado al modelo; antes es el estado previo.
// alCambiar(): cambio general (instantanea o conexion): la vista debe redibujar todo.
export function conectarPanel({ leer, fijar, alEvento, alCambiar }) {
  let pidiendo = false;

  async function sincronizar() {
    if (pidiendo) return;
    pidiendo = true;
    try {
      const inst = await obtenerEstado(TIMEOUT_ESTADO_MS);
      fijar(aplicarInstantanea(leer(), inst, Date.now()));
    } catch {
      // Sin respuesta: se conserva el modelo, pero la vista queda marcada sin enlace
      // y se reintenta mientras la conexion siga abierta.
      fijar({ ...leer(), enlaceOk: false });
      if (leer().conectado) setTimeout(sincronizar, REINTENTO_MS);
    } finally {
      pidiendo = false;
      alCambiar();
    }
  }

  return escucharEventos(
    (ev) => {
      const antes = leer().estado;
      let m = aplicarEvento(leer(), ev);
      // El reloj de la Pi puede diferir del navegador: el cambio acaba de ocurrir, se mide desde ahora.
      if (ev.tipo === "ESTADO") m = { ...m, estadoDesde: Date.now() };
      fijar(m);
      alEvento(ev, antes);
    },
    (conectado) => {
      fijar({ ...leer(), conectado });
      alCambiar();
      if (conectado) sincronizar();
    },
  );
}
