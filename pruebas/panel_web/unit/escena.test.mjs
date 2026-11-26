import test from "node:test";
import assert from "node:assert/strict";
import { posicionPieza, anguloAletas, cubosVisibles, bandaEnMarcha } from "../../../web/js/escena.js";

test("posicionPieza segun el estado", () => {
  assert.equal(posicionPieza("ESPERA"), "oculta");
  assert.equal(posicionPieza("PAUSA"), "oculta");
  assert.equal(posicionPieza("LECTURA_NFC"), "lector");
  assert.equal(posicionPieza("CLASIFICANDO"), "lector");
  assert.equal(posicionPieza("LIBERA_INSPECCION"), "compuerta");
  assert.equal(posicionPieza("CONFIRMA_SALIDA"), "compuerta");
  assert.equal(posicionPieza("RETORNO"), "oculta");
  assert.equal(posicionPieza(null), "oculta");
});

test("anguloAletas: hacia la categoria solo entre CLASIFICANDO y CONFIRMA_SALIDA", () => {
  assert.equal(anguloAletas("CLASIFICANDO", "A"), "A");
  assert.equal(anguloAletas("CONFIRMA_SALIDA", "B"), "B");
  assert.equal(anguloAletas("CLASIFICANDO", "R"), "centro");
  assert.equal(anguloAletas("CLASIFICANDO", null), "centro");
  assert.equal(anguloAletas("ESPERA", "A"), "centro");
  assert.equal(anguloAletas("RETORNO", "B"), "centro");
});

test("cubosVisibles es min(contenido, capacidad) sin negativos", () => {
  assert.equal(cubosVisibles(20, 15), 15);
  assert.equal(cubosVisibles(7, 15), 7);
  assert.equal(cubosVisibles(-1, 15), 0);
  assert.equal(cubosVisibles(3, 0), 0);
});

test("la banda solo corre en ESPERA, LIBERA_INSPECCION, CONFIRMA_SALIDA y RETORNO", () => {
  for (const e of ["ESPERA", "LIBERA_INSPECCION", "CONFIRMA_SALIDA", "RETORNO"]) assert.equal(bandaEnMarcha(e), true, e);
  for (const e of ["PAUSA", "LECTURA_NFC", "CLASIFICANDO", "ERROR", "EMERGENCIA", "PAUSA_CONTENEDOR"]) assert.equal(bandaEnMarcha(e), false, e);
});
