import test from "node:test";
import assert from "node:assert/strict";
import { crearModelo, aplicarInstantanea, aplicarEvento, tiempoEnEstado, contenedorLleno, casiLleno } from "../../../web/js/estado.js";

test("ESTADO actualiza estado y estadoDesde", () => {
  const m = aplicarEvento(crearModelo(), { tipo: "ESTADO", estado: "ESPERA", desde: 1000, ts: 1001 });
  assert.equal(m.estado, "ESPERA");
  assert.equal(m.estadoDesde, 1000);
});

test("LECTURA llena piezaActual", () => {
  const m = aplicarEvento(crearModelo(), { tipo: "LECTURA", uid: "AA", nombre: "Engrane", categoria: "A", motivo: null, ts: 5 });
  assert.equal(m.piezaActual.uid, "AA");
  assert.equal(m.piezaActual.nombre, "Engrane");
});

test("PIEZA del mismo uid limpia piezaActual y agrega al inicio", () => {
  let m = aplicarEvento(crearModelo(), { tipo: "PIEZA", seq: 1, uid: "BB", categoria: "B", motivo: null, ts: 1 });
  m = aplicarEvento(m, { tipo: "LECTURA", uid: "AA", categoria: "A", ts: 2 });
  m = aplicarEvento(m, { tipo: "PIEZA", seq: 2, uid: "AA", categoria: "A", motivo: null, ts: 3 });
  assert.equal(m.piezaActual, null);
  assert.equal(m.piezas[0].seq, 2);
  assert.equal(m.piezas[1].seq, 1);
});

test("PIEZA de otro uid no limpia piezaActual", () => {
  let m = aplicarEvento(crearModelo(), { tipo: "LECTURA", uid: "AA", categoria: "A", ts: 2 });
  m = aplicarEvento(m, { tipo: "PIEZA", seq: 2, uid: "ZZ", categoria: "R", ts: 3 });
  assert.equal(m.piezaActual.uid, "AA");
});

test("PIEZA reenviada del mismo uid no limpia piezaActual", () => {
  let m = aplicarEvento(crearModelo(), { tipo: "LECTURA", uid: "AA", categoria: "A", ts: 2 });
  m = aplicarEvento(m, { tipo: "PIEZA", seq: 2, uid: "AA", categoria: "A", reenvio: 1, tardio: true, ts: 3 });
  assert.equal(m.piezaActual.uid, "AA");
  assert.equal(m.piezas[0].seq, 2);
});

test("piezas se limita a 50", () => {
  let m = crearModelo();
  for (let i = 1; i <= 60; i++) m = aplicarEvento(m, { tipo: "PIEZA", seq: i, uid: "U", categoria: "A", ts: i });
  assert.equal(m.piezas.length, 50);
  assert.equal(m.piezas[0].seq, 60);
});

test("ESTADO ESPERA limpia piezaActual", () => {
  let m = aplicarEvento(crearModelo(), { tipo: "LECTURA", uid: "AA", categoria: "A", ts: 2 });
  m = aplicarEvento(m, { tipo: "ESTADO", estado: "ESPERA", desde: 9 });
  assert.equal(m.piezaActual, null);
});

test("aplicarEvento es puro", () => {
  const m0 = crearModelo();
  aplicarEvento(m0, { tipo: "ESTADO", estado: "ESPERA", desde: 9 });
  assert.equal(m0.estado, null);
});

test("aplicarInstantanea reemplaza todo y deja piezas nuevas primero", () => {
  let m = aplicarEvento(crearModelo(), { tipo: "LECTURA", uid: "AA", categoria: "A", ts: 2 });
  m = aplicarEvento(m, { tipo: "PIEZA", seq: 99, uid: "AA", categoria: "A", ts: 3 });
  m = aplicarInstantanea(m, {
    modo: "real", enlace_ok: true, estado: "CLASIFICANDO", estado_desde: 500,
    pieza_actual: { uid: "CC", nombre: "X", categoria: "B", motivo: null, ts: 4 },
    etiquetas: [{ uid: "CC", nombre: "X", categoria: "B" }],
    piezas: [{ seq: 1, uid: "A" }, { seq: 2, uid: "B" }],
    alertas: [{ id: 1, mensaje: "m", reconocida: false }],
    contenedores: { A: { contenido: 1, capacidad: 15 }, B: { contenido: 2, capacidad: 15 }, R: { contenido: 0, capacidad: 15 } },
  });
  assert.equal(m.estado, "CLASIFICANDO");
  assert.equal(m.estadoDesde, 500);
  assert.equal(m.enlaceOk, true);
  assert.equal(m.piezaActual.uid, "CC");
  assert.deepEqual(m.piezas.map(p => p.seq), [2, 1]);
  assert.equal(m.contenedores.B.contenido, 2);
  assert.equal(m.alertas.length, 1);
  assert.equal(m.etiquetas.length, 1);
});

test("CONTENEDORES, ENLACE, ETIQUETAS, ALERTA", () => {
  let m = aplicarEvento(crearModelo(), { tipo: "CONTENEDORES", contenedores: { A: { contenido: 3, capacidad: 15 } } });
  assert.equal(m.contenedores.A.contenido, 3);
  m = aplicarEvento(m, { tipo: "ENLACE", ok: true });
  assert.equal(m.enlaceOk, true);
  m = aplicarEvento(m, { tipo: "ETIQUETAS", version: 2, etiquetas: [{ uid: "A" }] });
  assert.equal(m.etiquetas.length, 1);
  m = aplicarEvento(m, { tipo: "ALERTA", id: 7, mensaje: "x", reconocida: false });
  assert.equal(m.alertas[0].id, 7);
  m = aplicarEvento(m, { tipo: "LATIDO", pendientes: 0, version_tabla: 2 });
  assert.equal(m.alertas.length, 1);
});

test("tiempoEnEstado", () => {
  const m = aplicarEvento(crearModelo(), { tipo: "ESTADO", estado: "ESPERA", desde: 1000 });
  assert.equal(tiempoEnEstado(m, 3500), 2.5);
  assert.equal(tiempoEnEstado(crearModelo(), 3500), null);
});

test("contenedorLleno y casiLleno", () => {
  assert.equal(contenedorLleno({ contenedores: { A: { contenido: 15, capacidad: 15 } } }), "A");
  assert.equal(contenedorLleno({ contenedores: { A: { contenido: 3, capacidad: 15 } } }), null);
  assert.equal(casiLleno({ contenido: 12, capacidad: 15 }), true);
  assert.equal(casiLleno({ contenido: 11, capacidad: 15 }), false);
  assert.equal(casiLleno({ contenido: 0, capacidad: 0 }), false);
});

test("instantanea compensa un reloj de la Pi adelantado una hora", () => {
  const hora = 3600000;
  const local = 1_000_000_000;
  const inst = { servidor_ahora: local + hora, estado_desde: local + hora - 2500, estado: "ESPERA" };
  const m = aplicarInstantanea(crearModelo(), inst, local);
  assert.equal(tiempoEnEstado(m, local), 2.5);
});

test("instantanea sin servidor_ahora no desplaza estado_desde", () => {
  const m = aplicarInstantanea(crearModelo(), { estado_desde: 500 }, 9999);
  assert.equal(m.estadoDesde, 500);
});
