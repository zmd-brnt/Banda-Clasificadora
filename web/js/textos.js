// Textos de la interfaz: nombres y frases de estado (spec 5.3).

export const ESTADOS = {
  PAUSA: { nombre: "Pausa", frase: "La banda está detenida. Pulsa «Arrancar» para empezar.", tipo: "ciclo" },
  ESPERA: { nombre: "Esperando pieza", frase: "La banda avanza y espera que llegue una pieza al lector.", tipo: "ciclo" },
  LECTURA_NFC: { nombre: "Leyendo etiqueta", frase: "La banda se detuvo y el lector está leyendo la etiqueta de la pieza.", tipo: "ciclo" },
  CLASIFICANDO: { nombre: "Clasificando", frase: "La compuerta se mueve hacia el contenedor que le toca a la pieza.", tipo: "ciclo" },
  LIBERA_INSPECCION: { nombre: "Liberando", frase: "La banda arranca y la pieza sale del lector.", tipo: "ciclo" },
  CONFIRMA_SALIDA: { nombre: "Confirmando salida", frase: "Se espera que la pieza pase por el sensor de salida.", tipo: "ciclo" },
  RETORNO: { nombre: "Retorno", frase: "La compuerta vuelve al centro para la siguiente pieza.", tipo: "ciclo" },
  PAUSA_CONTENEDOR: { nombre: "Contenedor lleno", frase: "Un contenedor llegó a su capacidad. Vacíalo para continuar.", tipo: "espera" },
  ERROR: { nombre: "Error", frase: "Algo falló (atasco o pieza perdida). Retira la pieza y restablece.", tipo: "error" },
  EMERGENCIA: { nombre: "Emergencia", frase: "Paro de emergencia. La banda está detenida.", tipo: "error" },
};

export const CICLO = ["PAUSA", "ESPERA", "LECTURA_NFC", "CLASIFICANDO", "LIBERA_INSPECCION", "CONFIRMA_SALIDA", "RETORNO"];

// Estado que sigue en el ciclo normal; null si el estado no pertenece al ciclo.
export function siguiente(estado) {
  const i = CICLO.indexOf(estado);
  if (i < 0) return null;
  return i === CICLO.length - 1 ? "ESPERA" : CICLO[i + 1];
}

export const CATEGORIA = { A: "Contenedor A", B: "Contenedor B", R: "Rechazo" };
