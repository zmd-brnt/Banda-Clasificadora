import test from "node:test";
import assert from "node:assert/strict";
import { ESTADOS, CICLO, siguiente, CATEGORIA } from "../../../web/js/textos.js";

test("cada estado tiene nombre, frase y tipo valido", () => {
  assert.equal(Object.keys(ESTADOS).length, 10);
  for (const [k, e] of Object.entries(ESTADOS)) {
    assert.ok(e.nombre && e.nombre.length > 0, k);
    assert.ok(e.frase && e.frase.length > 0, k);
    assert.ok(["ciclo", "espera", "error"].includes(e.tipo), k);
  }
});

test("siguiente recorre el ciclo", () => {
  assert.equal(siguiente("RETORNO"), "ESPERA");
  assert.equal(siguiente("PAUSA"), "ESPERA");
  assert.equal(siguiente("LECTURA_NFC"), "CLASIFICANDO");
  assert.equal(siguiente("ERROR"), null);
  assert.equal(siguiente("PAUSA_CONTENEDOR"), null);
  assert.equal(CICLO.length, 7);
});

test("categorias", () => {
  assert.equal(CATEGORIA.R, "Rechazo");
});
