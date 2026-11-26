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
    { ev: { tipo: "ESTADO", estado: "PAUSA", desde: 800, ts: 800 }, llegada: 5001 },          // anterior: se descarta
    { ev: { tipo: "ESTADO", estado: "LECTURA_NFC", desde: 1100, ts: 1100 }, llegada: 5100 },
    { ev: { tipo: "CONTENEDORES", contenedores: { A: { contenido: 2, capacidad: 15 } }, ts: 1200 }, llegada: 5200 },
  ];
  const m = reaplicarEventos(base, inst, pend);
  assert.equal(m.estado, "LECTURA_NFC");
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
