// Acceso al servidor de la Pi: instantanea, eventos en vivo y comandos.

async function pedir(metodo, ruta, cuerpo) {
  const opciones = { method: metodo, headers: {} };
  if (cuerpo !== undefined) {
    opciones.headers["Content-Type"] = "application/json";
    opciones.body = JSON.stringify(cuerpo);
  }
  try {
    const r = await fetch(ruta, opciones);
    let datos = {};
    try { datos = await r.json(); } catch { /* respuesta sin JSON */ }
    const ok = r.ok && datos.ok !== false;
    return { ok, mensaje: datos.mensaje || datos.error || (ok ? "enviado" : `error ${r.status}`), datos };
  } catch {
    return { ok: false, mensaje: "Sin conexión con el servidor", datos: {} };
  }
}

// timeoutMs > 0 aborta la peticion si el servidor no responde a tiempo (rechaza con AbortError).
export async function obtenerEstado(timeoutMs = 0) {
  const ctl = new AbortController();
  const reloj = timeoutMs > 0 ? setTimeout(() => ctl.abort(), timeoutMs) : null;
  try {
    return await pedirEstado(ctl.signal);
  } finally {
    if (reloj) clearTimeout(reloj);
  }
}

async function pedirEstado(signal) {
  const r = await fetch("/api/estado", { cache: "no-store", signal });
  if (!r.ok) throw new Error(`/api/estado respondió ${r.status}`);
  return r.json();
}

// EventSource se reconecta solo; al volver se avisa con true para que el llamador pida obtenerEstado().
export function escucharEventos(alEvento, alCambiarConexion) {
  const fuente = new EventSource("/api/eventos");
  fuente.onopen = () => alCambiarConexion(true);
  fuente.onerror = () => alCambiarConexion(false);
  fuente.onmessage = (e) => {
    let ev;
    try { ev = JSON.parse(e.data); } catch { return; }
    alEvento(ev);
  };
  return { cerrar() { fuente.close(); } };
}

export function enviarComando(cmd, extra = {}) {
  return pedir("POST", "/api/comando", { cmd, ...extra });
}

export function registrarEtiqueta(uid, nombre, categoria) {
  return pedir("POST", "/api/etiquetas", { uid, nombre, categoria });
}

export function borrarEtiqueta(uid) {
  return pedir("DELETE", `/api/etiquetas/${encodeURIComponent(uid)}`);
}

export function reconocerAlerta() {
  return pedir("POST", "/api/alertas/reconocer", {});
}
