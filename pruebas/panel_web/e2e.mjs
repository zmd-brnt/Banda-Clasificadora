// Prueba de punta a punta del panel contra el emulador del ESP32 y el servidor real.
// Lo lanza correr.sh (levanta emulador y servidor). Uso manual:
//   NODE_PATH=<playwright-skill>/node_modules node pruebas/panel_web/e2e.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const AQUI = dirname(fileURLToPath(import.meta.url));
const PUERTO = process.env.PUERTO || "8091";
const BASE = `http://127.0.0.1:${PUERTO}`;
const CAPTURAS = process.env.CAPTURAS || join(AQUI, "capturas");
mkdirSync(CAPTURAS, { recursive: true });

const NOMBRE = {
  PAUSA: "Pausa", ESPERA: "Esperando pieza", LECTURA_NFC: "Leyendo etiqueta", CLASIFICANDO: "Clasificando",
  LIBERA_INSPECCION: "Liberando", CONFIRMA_SALIDA: "Confirmando salida", RETORNO: "Retorno",
  PAUSA_CONTENEDOR: "Contenedor lleno", ERROR: "Error", EMERGENCIA: "Emergencia",
};

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const estadoApi = async () => (await fetch(`${BASE}/api/estado`)).json();
const nombreEstado = (page) => page.locator("#est-nombre").innerText();
const esperarEstado = (page, nombre, ms) =>
  page.waitForFunction((n) => document.getElementById("est-nombre")?.textContent === n, nombre, { timeout: ms });
const conteo = async (page, cat) => Number(await page.locator(`.pr-col[data-bin="${cat}"] .pr-num`).innerText());
const segundos = async (page) => {
  const t = (await page.locator("#est-tiempo").innerText()).trim();
  const m = /^([\d.]+) s$/.exec(t);
  return m ? Number(m[1]) : null;
};
function afirmar(cond, msg) { if (!cond) throw new Error(msg); }

const externas = [];
const navegador = await chromium.launch();
const ctx = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
ctx.on("request", (r) => {
  const u = new URL(r.url());
  if (!["http:", "https:", "ws:", "wss:"].includes(u.protocol)) return;
  if (u.hostname !== "127.0.0.1" && u.hostname !== "localhost") externas.push(r.url());
});
const pres = await ctx.newPage();
const oper = await ctx.newPage();
await pres.goto(`${BASE}/`);
await oper.goto(`${BASE}/operacion.html`);

const casos = [
  ["1. Pausa y Arrancar llevan a Esperando pieza en 3 s", async () => {
    await esperarEstado(pres, "Pausa", 10000);
    const btn = oper.locator("#btn-principal");
    await oper.waitForFunction(() => { const b = document.getElementById("btn-principal"); return b && !b.disabled && b.textContent === "Arrancar"; }, null, { timeout: 15000 });
    await btn.click();
    await esperarEstado(pres, "Esperando pieza", 3000);
  }],

  ["2. Ciclo: Leyendo etiqueta, pieza con UID y conteo +1", async () => {
    await esperarEstado(pres, "Esperando pieza", 5000);
    const antes = await conteo(pres, "R");   // sin etiquetas registradas todo va a Rechazo
    await esperarEstado(pres, "Leyendo etiqueta", 8000);
    await pres.waitForFunction(() => /UID/.test(document.getElementById("pieza-actual")?.textContent || ""), null, { timeout: 4000 });
    await esperarEstado(pres, "Esperando pieza", 8000);
    await pres.waitForFunction(([a]) => Number(document.querySelector('.pr-col[data-bin="R"] .pr-num').textContent) === a + 1, [antes], { timeout: 3000 });
  }],

  ["3. Recargar a mitad de ciclo conserva estado y tiempo", async () => {
    let ultimo = "";
    for (let intento = 0; intento < 4; intento++) {
      await esperarEstado(pres, "Esperando pieza", 8000);
      await pres.waitForFunction(() => parseFloat(document.getElementById("est-tiempo").textContent) >= 0.6, null, { timeout: 5000 });
      const previo = await segundos(pres);
      await pres.reload();
      await pres.waitForFunction(() => /^[\d.]+ s$/.test(document.getElementById("est-tiempo").textContent), null, { timeout: 5000 });
      const tras = await segundos(pres);
      const nombre = await nombreEstado(pres);
      const api = await estadoApi();
      if (nombre !== NOMBRE[api.estado] || nombre !== "Esperando pieza") { ultimo = `cambio de estado durante la recarga (${nombre} / ${api.estado})`; continue; }
      afirmar(tras >= previo - 0.3, `el tiempo se reinicio: antes ${previo} s, despues ${tras} s`);
      return;
    }
    throw new Error(ultimo);
  }],

  ["4. Contenedor lleno: Vaciar Rechazo y el ciclo sigue", async () => {
    await oper.fill("#cap-R", "1");
    await oper.click("#capbtn-R");
    await esperarEstado(pres, "Contenedor lleno", 15000);
    await oper.waitForFunction(() => document.getElementById("btn-principal")?.textContent === "Vaciar Rechazo", null, { timeout: 3000 });
    afirmar(!(await oper.getByRole("button", { name: "Arrancar", exact: true }).count()), "aparece Arrancar con el contenedor lleno");
    await oper.waitForFunction(() => { const b = document.getElementById("btn-principal"); return b && !b.disabled; }, null, { timeout: 3000 });
    await oper.click("#btn-principal");
    await pres.waitForFunction(() => document.getElementById("est-nombre").textContent !== "Contenedor lleno", null, { timeout: 4000 });
    await oper.fill("#cap-R", "15");   // se restaura para los casos siguientes
    await oper.click("#capbtn-R");
    await esperarEstado(pres, "Esperando pieza", 8000);
  }],

  ["5. Paro de emergencia y Restablecer", async () => {
    await oper.click("#btn-paro");
    await oper.locator("#dialogo[open]").waitFor({ timeout: 3000 });
    await oper.click("#dlg-ok");
    await esperarEstado(pres, "Emergencia", 4000);
    await oper.waitForFunction(() => { const b = document.getElementById("btn-principal"); return b && !b.disabled && b.textContent === "Restablecer"; }, null, { timeout: 4000 });
    await oper.click("#btn-principal");
    await esperarEstado(pres, "Esperando pieza", 4000);
  }],

  ["6. Servidor caido muestra el banner y al volver desaparece", async () => {
    const pid = Number(readFileSync(process.env.SERVIDOR_PID_ARCHIVO, "utf8"));
    process.kill(pid);
    await pres.waitForFunction(() => !document.getElementById("banner").hidden, null, { timeout: 5000 });
    afirmar((await pres.locator("#banner").innerText()).trim() === "Sin conexión con la banda", "texto del banner distinto");
    await pres.screenshot({ path: join(CAPTURAS, "caso6-sin-conexion.png") });
    const [cmd, ...args] = process.env.SERVIDOR_CMD.split(" ");
    const hijo = spawn(cmd, args, { detached: true, stdio: ["ignore", require("node:fs").openSync(process.env.SERVIDOR_LOG, "a"), "ignore"] });
    hijo.unref();
    writeFileSync(process.env.SERVIDOR_PID_ARCHIVO, String(hijo.pid));
    await pres.waitForFunction(() => document.getElementById("banner").hidden, null, { timeout: 40000 });
    await pres.waitForFunction(() => !["Conectando", "Sin datos"].includes(document.getElementById("est-nombre").textContent), null, { timeout: 5000 });
    let coincide = false;
    for (let i = 0; i < 4 && !coincide; i++) {   // el estado puede cambiar entre las dos lecturas
      const api = await estadoApi();
      coincide = (await nombreEstado(pres)) === NOMBRE[api.estado];
      if (!coincide) await dormir(300);
    }
    afirmar(coincide, "tras volver el servidor el estado del panel no coincide con /api/estado");
  }],

  ["7. Sin peticiones a dominios externos", async () => {
    afirmar(externas.length === 0, `peticiones externas: ${externas.join(", ")}`);
  }],
];

let fallos = 0;
for (const [titulo, fn] of casos) {
  try {
    await fn();
    console.log(`ok     ${titulo}`);
  } catch (e) {
    fallos++;
    console.log(`FALLA  ${titulo}\n       ${String(e.message).split("\n")[0]}`);
    await pres.screenshot({ path: join(CAPTURAS, `falla-${titulo.split(".")[0]}-presentacion.png`) }).catch(() => {});
    await oper.screenshot({ path: join(CAPTURAS, `falla-${titulo.split(".")[0]}-operacion.png`) }).catch(() => {});
  }
}
await pres.screenshot({ path: join(CAPTURAS, "final-presentacion.png") }).catch(() => {});
await oper.screenshot({ path: join(CAPTURAS, "final-operacion.png") }).catch(() => {});
await navegador.close();
process.exit(fallos ? 1 : 0);
