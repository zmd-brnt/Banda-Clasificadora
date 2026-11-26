import { test } from "node:test";
import assert from "node:assert/strict";
import { crearModelo } from "../../../web/js/estado.js";
import { botonPrincipal, razonSinEnlace, rechazoVigente, marcarReconocidas, validarCapacidad, textoVaciar, CONFIRMACION } from "../../../web/js/operacion_logica.js";

const con = (cambios) => ({ ...crearModelo(), conectado: true, enlaceOk: true, sincronizado: true, ...cambios });

test("PAUSA ofrece Arrancar", () => {
  assert.deepEqual(botonPrincipal(con({ estado: "PAUSA" })), { accion: "ARRANCAR", categoria: null, texto: "Arrancar" });
});
test("ERROR y EMERGENCIA ofrecen Restablecer", () => {
  for (const estado of ["ERROR", "EMERGENCIA"]) assert.equal(botonPrincipal(con({ estado })).accion, "RESTABLECER");
});
test("contenedor lleno tiene prioridad y nombra la categoria", () => {
  const m = con({ estado: "PAUSA_CONTENEDOR", contenedores: { A: { contenido: 1, capacidad: 5 }, B: { contenido: 4, capacidad: 4 }, R: { contenido: 0, capacidad: 5 } } });
  assert.deepEqual(botonPrincipal(m), { accion: "VACIADO", categoria: "B", texto: "Vaciar Contenedor B" });
});
test("en marcha queda deshabilitado", () => {
  for (const estado of ["ESPERA", "CLASIFICANDO", null]) {
    const b = botonPrincipal(con({ estado }));
    assert.equal(b.accion, null);
    assert.equal(b.texto, "En marcha");
  }
});
test("razon sin enlace", () => {
  assert.equal(razonSinEnlace(con({})), null);
  assert.match(razonSinEnlace(con({ conectado: false })), /servidor/);
  assert.match(razonSinEnlace(con({ enlaceOk: false })), /ESP32/);
  assert.match(razonSinEnlace(con({ sincronizado: false })), /datos actuales/);
});
test("rechazo vigente: ignora reconocidas y descartadas, toma la mas nueva", () => {
  const al = (id, codigo, reconocida = false) => ({ id, codigo, reconocida, mensaje: "m" + id });
  const m = con({ alertas: [al(5, "RESTABLECER_RECHAZADO"), al(4, "OTRA"), al(3, "RESTABLECER_RECHAZADO")] });
  assert.equal(rechazoVigente(m).id, 5);
  assert.equal(rechazoVigente(m, 5), null);
  assert.equal(rechazoVigente(marcarReconocidas(m)), null);
  assert.equal(rechazoVigente(con({})), null);
});

test("validarCapacidad acepta 1..999 enteros", () => {
  assert.deepEqual(validarCapacidad("1"), { ok: true, valor: 1 });
  assert.deepEqual(validarCapacidad(" 999 "), { ok: true, valor: 999 });
  for (const mal of ["", "0", "1000", "-3", "2.5", "abc", null]) assert.equal(validarCapacidad(mal).ok, false, String(mal));
});
test("textos de vaciado usan el nombre de la categoria", () => {
  assert.equal(textoVaciar("R"), "Vaciar Rechazo");
  assert.equal(textoVaciar("A"), "Vaciar Contenedor A");
  assert.equal(CONFIRMACION.vaciado("R"), "Rechazo vaciado");
  assert.equal(CONFIRMACION.vaciado("B"), "Contenedor B vaciado");
});
