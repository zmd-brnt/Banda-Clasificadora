import test from "node:test";
import assert from "node:assert/strict";
import { crearModelo, aplicarInstantanea, aplicarEvento, enVivo, reaplicarEventos, eventoLocal } from "../../../web/js/estado.js";

const HORA = 3600000;

test("enVivo exige conexion, enlace e instantanea", () => {
  const m = { ...crearModelo(), conectado: true, enlaceOk: true };
  assert.equal(enVivo(m), false);
  assert.equal(enVivo({ ...m, sincronizado: true }), true);
  assert.equal(enVivo(aplicarInstantanea({ ...m }, { enlace_ok: true }, 0)), true);
});

test("ENLACE ok no devuelve 'en vivo' a un modelo no sincronizado", () => {
  const m = { ...crearModelo(), conectado: true, sincronizado: false };
  assert.equal(enVivo(aplicarEvento(m, { tipo: "ENLACE", ok: true })), false);
});

test("reaplica eventos posteriores a la instantanea y descarta los anteriores", () => {
  const inst = { servidor_ahora: 1000, estado: "ESPERA", estado_desde: 900, enlace_ok: true,
    contenedores: { A: { contenido: 1, capacidad: 15 } }, piezas: [], alertas: [] };
  const base = aplicarInstantanea({ ...crearModelo(), conectado: true }, inst, 5000);
  const pend = [
    { ev: { tipo: "ESTADO", estado: "PAUSA", desde: 800 }, llegada: 5001 },                  // anterior: se descarta
    { ev: { tipo: "ESTADO", estado: "LECTURA_NFC", desde: 1100 }, llegada: 5100 },
    { ev: { tipo: "CONTENEDORES", contenedores: { A: { contenido: 2, capacidad: 15 } } }, llegada: 5200 },
  ];
  const m = reaplicarEventos(base, inst, pend);
  assert.equal(m.estado, "LECTURA_NFC");
  assert.notEqual(m.estado, "PAUSA");
  assert.equal(m.estadoDesde, 5100);
  assert.equal(m.contenedores.A.contenido, 2);
});

test("reaplicar no duplica piezas ni alertas que la instantanea ya trae", () => {
  const inst = { servidor_ahora: 1000, enlace_ok: true, piezas: [{ epoca: 1, seq: 7, ts: 990 }], alertas: [{ id: 3, ts: 990 }] };
  const base = aplicarInstantanea(crearModelo(), inst, 1000);
  const pend = [
    { ev: { tipo: "PIEZA", epoca: 1, seq: 7, ts: 1000, uid: null }, llegada: 1 },
    { ev: { tipo: "ALERTA", id: 3, ts: 1000 }, llegada: 1 },
    { ev: { tipo: "PIEZA", epoca: 1, seq: 8, ts: 1001, uid: null }, llegada: 2 },
  ];
  const m = reaplicarEventos(base, inst, pend);
  assert.equal(m.piezas.length, 2);
  assert.equal(m.alertas.length, 1);
  assert.equal(m.piezas[0].seq, 8);
});

test("horas de piezas y alertas de la instantanea pasan al reloj local (Pi una hora adelantada)", () => {
  const local = 2_000_000_000;
  const inst = { servidor_ahora: local + HORA, enlace_ok: true, piezas: [{ ts: local + HORA - 5000 }],
    alertas: [{ id: 1, ts: local + HORA - 7000 }], pieza_actual: { uid: "AA", ts: local + HORA - 1000 } };
  const m = aplicarInstantanea(crearModelo(), inst, local);
  assert.equal(m.piezas[0].ts, local - 5000);
  assert.equal(m.alertas[0].ts, local - 7000);
  assert.equal(m.piezaActual.ts, local - 1000);
});

test("eventos en vivo usan la hora local de llegada", () => {
  assert.equal(eventoLocal({ tipo: "PIEZA", ts: 1 }, 99).ts, 99);
  assert.equal(eventoLocal({ tipo: "ALERTA", ts: 1 }, 99).ts, 99);
  assert.equal(eventoLocal({ tipo: "ESTADO", estado: "X", desde: 1, ts: 1 }, 99).desde, 99);
  assert.deepEqual(eventoLocal({ tipo: "LATIDO" }, 99), { tipo: "LATIDO" });
});

test("reconexion con instantanea en vuelo: se descarta la vieja y se pide una nueva", async () => {
  const fuentes = [];
  globalThis.EventSource = class { constructor() { fuentes.push(this); } close() {} };
  const peticiones = [];
  globalThis.fetch = (ruta) => new Promise((resolve) => peticiones.push({ ruta, resolve }));
  const respuesta = (estado) => ({ ok: true, json: async () => ({ servidor_ahora: Date.now(), estado, enlace_ok: true, piezas: [], alertas: [] }) });
  const { conectarPanel } = await import("../../../web/js/conexion.js");
  let modelo = crearModelo();
  const con = conectarPanel({ leer: () => modelo, fijar: (m) => { modelo = m; }, alEvento() {}, alCambiar() {} });
  const esperar = () => new Promise((r) => setImmediate(r));
  try {
    fuentes[0].onopen();                       // conecta: instantanea 1 en vuelo
    assert.equal(peticiones.length, 1);
    fuentes[0].onerror();                      // cae SSE
    fuentes[0].onopen();                       // reconecta con la 1 aun en vuelo
    peticiones[0].resolve(respuesta("VIEJO")); // la 1 responde: fue pedida antes de la reconexion
    await esperar(); await esperar();
    assert.equal(peticiones.length, 2, "debe pedirse una instantanea nueva");
    assert.equal(modelo.sincronizado, false, "la vieja no marca sincronizado");
    assert.notEqual(modelo.estado, "VIEJO");
    peticiones[1].resolve(respuesta("NUEVO"));
    await esperar(); await esperar();
    assert.equal(modelo.sincronizado, true);
    assert.equal(modelo.estado, "NUEVO");
  } finally {
    con.cerrar();
    delete globalThis.EventSource; delete globalThis.fetch;
  }
});
