# Panel en vivo, documentación nueva y optimización — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rama `entrega-final` (sin historial) con el código vigente ajustado, el comando `RESTABLECER` y el mensaje `LECTURA`, el panel web nuevo (presentación + operación) y documentación escrita desde cero.

**Architecture:** ESP32 (firmware Arduino) ↔ UART ↔ Raspberry Pi (Python stdlib: supervisor + HTTP/SSE + SQLite) → navegador (HTML/CSS/JS sin compilación, servido por la Pi desde `web/`). La lógica pura se prueba en PC: C++ con g++, Python con unittest, JS con `node --test`; el panel completo con Playwright contra el ESP32 emulado.

**Tech Stack:** C++17 / Arduino-ESP32 (core 3.3.12, `arduino-cli`), Python 3.12 stdlib, JS ES modules, Playwright (node, en la PC de desarrollo), fuentes Fraunces + Figtree (woff2 locales, OFL).

**Spec:** `docs/superpowers/specs/2026-11-25-panel-docs-optimizacion-design.md` (léelo completo antes de cada tarea; las secciones citadas abajo son las de ese documento).

## Global Constraints

- Idioma de código, comentarios, interfaz y documentos: español (sin acentos en identificadores C++/Python, como el código actual).
- Fecha límite: viernes 27-nov-2026. Prioridad: tareas 1–9 antes que 10–12.
- Nada de compilación ni Node en la Pi; `web/` funciona sin internet (fuentes locales, sin CDN).
- Protocolo: si cambia una trama, cambian **ambos lados, los tests y `docs/protocolo-uart.md`** en la misma tarea o la siguiente.
- Paleta exacta (spec §5.2): `--bg #E8DCC4`, `--panel #2A2522`, `--ink #2A2522`, `--on-panel #F3EBDD`, `--steel #8C6B47`, `--muted #8A8178`, `--signal #2D46E0`, `--ok #3E9C6B`, `--warn #E9A23B`, `--danger #D2452E`. Cambiar un valor requiere confirmación del usuario.
- Tipografía: Fraunces (títulos, numerales; ejes opsz y SOFT=100, peso 600–700) + Figtree (texto).
- Prohibido en la interfaz: texto encima de la escena 3D, etiquetas en monoespaciada, cejas en MAYÚSCULAS, «→» en botones, separadores con punto medio.
- Contraste de texto ≥ 4.5:1 (≥ 3:1 solo para texto ≥ 24 px); `prefers-reduced-motion` desactiva animaciones.
- No hacer `git push` ni tocar la rama `zeus-master` ni su árbol de trabajo (`../Banda-Clasificadora`).
- Commits pequeños por tarea, mensaje en español, terminados con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Rutas y comandos

- `REPO=/home/brent/universidad/noveno/embebidos/Banda-Clasificadora` (repo con `zeus-master`, NO se modifica)
- `WT=/home/brent/universidad/noveno/embebidos/Banda-Clasificadora-entrega` (worktree de `entrega-final`; todo el trabajo va aquí)
- `SRC=/home/brent/universidad/noveno/embebidos/Proyecto-Final` (copia de origen del código vigente)
- `MOCK=/home/brent/universidad/noveno/embebidos/Proyecto-Final/.superpowers/brainstorm/14269-1795650856/content/estilo-presentacion-v6.html` (mockup aprobado: tarjeta **P**, prefijo `mk-p-`)
- `GEN=/tmp/claude-1000/-home-brent-universidad-noveno-embebidos-Proyecto-Final/042d24a7-7900-4f47-89ca-36c5143a8d2e/scratchpad/` (generadores Python de la escena: `gen_nop.py`, `patch_nop.py`, `tail_nop.py`, `scene_klm.py`, `gen_ij.py`)
- Pruebas firmware: `$WT/firmware/test/correr_pruebas.sh` → «TODAS LAS PRUEBAS PASARON»
- Compilar firmware: `arduino-cli compile --fqbn esp32:esp32:esp32 $WT/firmware/banda_clasificadora` → sin errores
- Pruebas Pi: `cd $WT/rpi && python3 -m unittest discover -s tests -t .` → `OK`
- Pruebas JS: `node --test $WT/pruebas/panel_web/unit/` → todas `ok`
- Playwright: `PW=$(ls -d ~/.claude/plugins/cache/*/playwright-skill/*/skills/playwright-skill | head -1)`; ejecutar scripts con `cd $PW && NODE_PATH=$PW/node_modules node <script>`

## Review Focus

1. **Página abierta a mitad de ciclo o recargada**: debe mostrar estado, pieza actual y «Tiempo en este estado» correctos (de `/api/estado`), no ceros ni datos de la sesión anterior → prueba en Tarea 4 (`instantanea` trae `estado_desde` y `pieza_actual`) y en Tarea 10 (recarga a mitad de ciclo).
2. **SSE se corta y vuelve** (Pi reiniciada, wifi): la vista muestra «Sin conexión con la banda», luego vuelve a pedir `/api/estado` y reemplaza el modelo → prueba en Tarea 6 (`aplicarInstantanea` reemplaza todo) y Tarea 10 (matar y relanzar servidor).
3. **`RESTABLECER` con pieza frente a un sensor**: no arranca y la web muestra el motivo → Tarea 2 (firmware) y Tarea 5 (emulador responde `RESTABLECER_RECHAZADO`) y Tarea 10.
4. **Contenedor lleno**: «Arrancar» no aparece; aparece «Vaciar contenedor X»; tras `VACIADO` el ciclo continúa → Tareas 2, 5, 9, 10.
5. **Etiqueta sin registrar / lectura fallida**: la pieza actual muestra «Sin registro» o «Sin lectura», categoría Rechazo, y las aletas apuntan al centro → Tareas 4, 6, 10.

---

### Task 0: Rama vacía `entrega-final` con el código vigente

**Files:**
- Create: `$WT/` (worktree huérfano), `$WT/.gitignore`
- Copy: `$SRC/{README.md,firmware,rpi,pruebas}` → `$WT/` (sin `.pio/`, `build/`, `__pycache__/`)
- Copy: `$SRC/docs/*.md` (los 7 documentos actuales) → `$WT/docs/historico/` sin modificar
- Copy: spec y este plan → `$WT/docs/superpowers/{specs,plans}/`

- [ ] **Step 1: Crear worktree huérfano**
  Run: `git -C $REPO worktree add --orphan -b entrega-final $WT`
  Expected: `$WT` existe, `git -C $WT status` dice «No commits yet». `git -C $REPO status` sigue mostrando solo ` M firmware/banda_clasificadora/config.h`.
- [ ] **Step 2: Copiar archivos** con `rsync -a --exclude .pio --exclude build --exclude __pycache__` según la lista de arriba. `.gitignore` = el de `$REPO/.gitignore` + línea `.superpowers/` + `pruebas/panel_web/capturas/` + `node_modules/`.
- [ ] **Step 3: Línea base**
  Run: pruebas firmware, compilar firmware, pruebas Pi.
  Expected: firmware PASA y compila (anotar el uso de flash/RAM que imprime `arduino-cli`); Pi: solo falla `test_servidor.TestServidor.test_panel_y_estado` (no existe `web/`). Si hay otra falla, detenerse y reportar.
- [ ] **Step 4: Commit** `git add -A && git commit -m "Base de la entrega final: código vigente sin historial previo"`

### Task 1: Comando `RESTABLECER` en la lógica pura del firmware

**Files:**
- Modify: `firmware/banda_clasificadora/protocolo.h` (enum `TipoComando`), `protocolo.cpp` (`interpretarComando`)
- Test: `firmware/test/test_logica.cpp`

**Interfaces:**
- Produces: `proto::CMD_RESTABLECER` (cuerpo exacto `"RESTABLECER"`, sin campos).

- [ ] **Step 1: Test** `pruebaComandoRestablecer()`: `interpretarComando("RESTABLECER", c)` → `true` y `c.tipo == proto::CMD_RESTABLECER`; `"RESTABLECER,1"` → `false`; `"restablecer"` → `false`. Registrar la función en `main`.
- [ ] **Step 2:** correr pruebas → FALLA (no compila: `CMD_RESTABLECER` no existe).
- [ ] **Step 3:** agregar `CMD_RESTABLECER` al enum (comentario `// RESTABLECER  (arranque / salir de ERROR o EMERGENCIA, desde el panel)`) y la rama `strcmp(cuerpo, "RESTABLECER") == 0` en `interpretarComando`.
- [ ] **Step 4:** pruebas → PASAN.
- [ ] **Step 5: Commit** `"Firmware: comando RESTABLECER en el protocolo"`

### Task 2: Firmware sin botón, `RESTABLECER`, `LECTURA` y menos escrituras en flash

**Files:**
- Modify: `firmware/banda_clasificadora/banda_clasificadora.ino`, `interfaz.h/.cpp`, `config.h`, `enlace.h/.cpp`, `ultrasonico.h` (si `mediciones` no se usa)

**Interfaces:**
- Consumes: `proto::CMD_RESTABLECER` (Task 1).
- Produces (tramas ESP32→Pi, usadas por Tasks 3 y 5):
  - `LECTURA,<uid|->,<A|B|R>,<OK|SIN_LECTURA|NO_REGISTRADA>` — `void Enlace::lectura(const char* uid, char categoria, uint8_t motivo)`; se envía en `LECTURA_NFC` justo después del `Serial.printf("  UID %s ...")` (ambas ramas: leído o tiempo agotado), **antes** de revisar si el contenedor está lleno. No se encola ni espera ACK; no se envía si `MODO_SOLO_ESP32`.
  - `ALERTA,ARRANQUE,<PANEL|MONITOR>`, `ALERTA,RESTABLECIDO,<PANEL|MONITOR>`
  - `ALERTA,RESTABLECER_RECHAZADO,<PIEZA_PRESENTE|ESTADO>`

- [ ] **Step 1: Quitar el botón**: borrar la clase `BotonRestablecer` (`interfaz.h/.cpp`), `PIN_RESTABLECER` de `config.h` (dejar comentario «GPIO36 libre»), `boton.begin()` y `if (boton.pulsado()) restablecer();` del `.ino`. Actualizar comentarios que mencionen el botón (incluido el mensaje de `setup` y `entrarEmergencia`/`entrarError`: «Pulsa Arrancar en el panel o 'r' en el Monitor Serial»).
- [ ] **Step 2: `void restablecer(const char* origen)`** (`origen` = `"PANEL"` o `"MONITOR"`):
  - `PAUSA` → igual que hoy, alerta `ARRANQUE,<origen>`.
  - `ERROR`/`EMERGENCIA` → igual que hoy, alerta `RESTABLECIDO,<origen>`; si hay pieza frente a un sensor, además de lo actual envía `ALERTA,RESTABLECER_RECHAZADO,PIEZA_PRESENTE`.
  - cualquier otro estado (incluido `PAUSA_CONTENEDOR`) → **no hace nada** más que imprimir y enviar `ALERTA,RESTABLECER_RECHAZADO,ESTADO`. Se borra el bloque de «vaciado local».
  - `case 'r'` del Monitor → `restablecer("MONITOR")`; `alRecibirComando` agrega `case proto::CMD_RESTABLECER: restablecer("PANEL"); break;`.
  - Nueva tecla del Monitor `'v'`: en `PAUSA_CONTENEDOR` vacía el contenedor de `categoriaActual` con la misma lógica que `CMD_VACIADO` (extraer `void vaciarContenedor(char categoria)` y usarlo en ambos); fuera de ese estado imprime «Solo se vacía con un contenedor lleno; desde el panel usa Vaciar». Actualizar la ayuda `'h'`.
  - Verificar en el código que `CMD_VACIADO` en `PAUSA_CONTENEDOR` sí reanuda el ciclo (spec protocolo §3: «continúa si estaba en PAUSA_CONTENEDOR»); si no lo hace, implementarlo dentro de `vaciarContenedor`.
- [ ] **Step 3: `LECTURA`**: implementar `Enlace::lectura` con el mismo formato de campos que `enviarEvento` (`nombreMotivo`). Llamarla en `LECTURA_NFC` como se indica arriba.
- [ ] **Step 4: Flash**: `guardarPendientes()` se llama solo al **agregar** un evento a la cola, no al recibir `ACK`. Dejar comentario en el lugar del ACK: «No se guarda en NVS: tras un reinicio se puede reenviar un evento ya confirmado; la Pi lo descarta como duplicado y responde ACK».
- [ ] **Step 5: Limpieza**: `Serial2.begin(115200, ...)` → `UART_BAUD`; números mágicos del `.ino` (30 ms, 150, 1500, 800, 500) e `interfaz.cpp` (120/240/360/300/800) a constantes con nombre en `config.h`; borrar bloque `#if RETARDO_PARO_MS` y la constante; borrar `Ultrasonicos::mediciones` si nadie lo usa; si `prefs.begin(...)` devuelve `false`, imprimir advertencia por Serial.
- [ ] **Step 6: Verificar**: pruebas firmware PASAN; `arduino-cli compile` sin errores ni warnings nuevos; `grep -rn "RESTABLECER\|Restablecer\|PIN_RESTABLECER\|boton" firmware/` no deja referencias al botón físico.
- [ ] **Step 7: Commit** `"Firmware: sin botón físico, RESTABLECER desde el panel, LECTURA y menos escrituras en flash"`

### Task 3: Protocolo de la Pi: `LECTURA`, `RESTABLECER` y textos de alertas

**Files:**
- Modify: `rpi/banda/protocolo.py`
- Test: `rpi/tests/test_protocolo.py`

**Interfaces:**
- Produces: `interpretar("LECTURA,...")` → `{'tipo':'LECTURA','uid':str|None,'categoria':'A'|'B'|'R','motivo':None|'SIN_LECTURA'|'NO_REGISTRADA'}` (mismas reglas que PIEZA: `-`→None, `OK`→None); `cmd_restablecer() -> "RESTABLECER"`.

- [ ] **Step 1: Tests**
  - `test_lectura_ok`: `interpretar("LECTURA,04A31FB26C8000,A,OK")` == `{"tipo":"LECTURA","uid":"04A31FB26C8000","categoria":"A","motivo":None}`
  - `test_lectura_sin_lectura`: `"LECTURA,-,R,SIN_LECTURA"` → `uid None`, `motivo "SIN_LECTURA"`
  - `test_lectura_invalida`: `"LECTURA,-,X,OK"` y `"LECTURA,-,R"` lanzan `ErrorProtocolo`
  - `test_cmd_restablecer`: `cmd_restablecer() == "RESTABLECER"`
  - `test_alerta_restablecer_rechazado`: `describir_alerta("RESTABLECER_RECHAZADO","PIEZA_PRESENTE")` → nivel `"advertencia"` y el mensaje contiene «pieza»
  - `test_alerta_arranque_origen`: `describir_alerta("ARRANQUE","PANEL")[1]` contiene «panel»
- [ ] **Step 2:** correr → FALLAN.
- [ ] **Step 3:** implementar. Textos nuevos de `ALERTAS` (sin mencionar botón físico): `ARRANQUE` «Banda puesta en marcha (desde {detalle}).», `RESTABLECIDO` «Sistema restablecido (desde {detalle}).», `RESTABLECER_RECHAZADO` advertencia «No se pudo restablecer: {detalle}.» con `detalle` traducido (`PIEZA_PRESENTE` → «hay una pieza frente a un sensor, retírala», `ESTADO` → «en este estado no hay nada que restablecer»), `ATASCO`/`SIN_SALIDA`/`EMERGENCIA` terminan en «…y pulsa Arrancar / Restablecer en el panel.», `CONTENEDOR_LLENO` «Contenedor {detalle} lleno: vacíalo para continuar.», `VACIADO` «Contenedor {detalle} vaciado.». `PANEL`→«el panel», `MONITOR`→«el Monitor Serial». Actualizar el docstring de `interpretar`.
- [ ] **Step 4:** pruebas Pi de protocolo PASAN.
- [ ] **Step 5: Commit** `"Pi: LECTURA, RESTABLECER y alertas sin botón físico"`

### Task 4: Supervisor: pieza actual, `estado_desde`, comando `RESTABLECER` e instantánea liviana

**Files:**
- Modify: `rpi/banda/supervisor.py`
- Test: `rpi/tests/test_supervisor.py` (o nuevo `rpi/tests/test_supervisor_panel.py` con un `Supervisor` + `BaseDatos` temporal y una lista como `escribir`)

**Interfaces:**
- Consumes: Task 3.
- Produces (contrato con la web, Tasks 6–9):
  - SSE `{"tipo":"LECTURA","uid":str|None,"nombre":str|None,"categoria":"A"|"B"|"R","motivo":str|None,"ts":ms}` (`nombre` = nombre registrado de la etiqueta o `None`)
  - SSE `{"tipo":"ESTADO","estado":str,"desde":ms}` (se elimina el campo `detalle` vacío)
  - `instantanea()` agrega `"estado_desde": ms|None`, `"pieza_actual": <dict LECTURA sin 'tipo'>|None`; `"piezas"` limitado a las últimas **50**.
  - `comando({"cmd":"RESTABLECER"})` envía `RESTABLECER`.
  - `pieza_actual` se pone en `None` al procesar la `PIEZA` con el mismo `uid` (o cualquier `PIEZA` si `uid` es `None`) y al recibir `ESTADO` en `ESPERA`, `PAUSA`, `ERROR`, `EMERGENCIA`.

- [ ] **Step 1: Tests**
  - `test_lectura_publica_y_guarda`: registrar etiqueta `04A31FB26C8000` nombre «Engrane 1» cat A; procesar trama válida `LECTURA,04A31FB26C8000,A,OK`; el SSE recibido tiene `nombre == "Engrane 1"`; `instantanea()["pieza_actual"]["nombre"] == "Engrane 1"`.
  - `test_pieza_limpia_pieza_actual`: tras la LECTURA, procesar la `PIEZA` del mismo uid → `pieza_actual is None`.
  - `test_estado_espera_limpia_pieza_actual` y `test_estado_desde_en_instantanea` (`estado_desde` no es `None` tras un `ESTADO` y cambia al siguiente `ESTADO`).
  - `test_comando_restablecer`: `comando({"cmd":"RESTABLECER"})[0] is True` y lo último escrito es `protocolo.trama("RESTABLECER")`.
  - `test_instantanea_limita_piezas`: con 60 piezas en la base, `len(instantanea()["piezas"]) == 50`.
- [ ] **Step 2:** correr → FALLAN.
- [ ] **Step 3:** implementar (`_lectura`, registro en el diccionario de manejadores, `self.pieza_actual`, `self.estado_desde`). Limpieza pedida por el spec §7: quitar la doble llamada a `tabla_sync()` en `sincronizar`, y los parámetros `ahora` sin uso solo si no los exige la firma común de manejadores (si la exige, dejarlos y no tocar).
- [ ] **Step 4: Servidor HTTP** (`rpi/banda/servidor.py`, tests en `rpi/tests/test_servidor.py`): tests `test_content_length_negativo` (cabecera `Content-Length: -1` en `POST /api/comando` → respuesta 400 inmediata, sin colgarse; usar `socket` crudo con timeout 2 s), `test_cuerpo_demasiado_grande` (`Content-Length: 70000` → 413), `test_delete_con_cuerpo` (DELETE con cuerpo seguido de un GET en la misma conexión keep-alive funciona). Implementar: rechazar `Content-Length` no numérico/negativo (400) o > 65536 (413); `do_DELETE` lee y descarta el cuerpo. `rpi/servidor.py`: reemplazar `time.sleep(0.3)` por `join(timeout=1)` del hilo UART si existe la referencia; si no es posible sin reestructurar, dejarlo con comentario de por qué.
- [ ] **Step 5:** todas las pruebas Pi PASAN salvo `test_panel_y_estado` (se arregla en Task 8).
- [ ] **Step 6: Commit** `"Pi: pieza actual, tiempo en estado, RESTABLECER, instantánea liviana y servidor más robusto"`

### Task 5: ESP32 emulado con ciclo completo

**Files:**
- Modify: `rpi/emulador_esp32.py`
- Test: `rpi/tests/test_supervisor.py` (casos nuevos con la clase `Banco` existente)

**Interfaces:**
- Produces (lo usa Task 10): el emulador arranca en `PAUSA`; `RESTABLECER` lo pone en `ESPERA` (o responde `ALERTA,RESTABLECER_RECHAZADO,ESTADO` si no está en `PAUSA`/`ERROR`/`EMERGENCIA`); en `ESPERA` y sin pausa, cada `--intervalo` s (por defecto 4) ejecuta un ciclo: `ESTADO,LECTURA_NFC` → +0.6 s `LECTURA,...` y `ESTADO,CLASIFICANDO` (o `ESTADO,PAUSA_CONTENEDOR` + `ALERTA,CONTENEDOR_LLENO,cat` si está lleno) → +0.4 s `LIBERA_INSPECCION` → +0.5 s `CONFIRMA_SALIDA` → +0.8 s `PIEZA` + `CONTENEDORES` + `RETORNO` → +0.3 s `ESPERA`. Implementar con una cola de pasos `(t, fn)` atendida en `tick(ahora)`; `VACIADO` en `PAUSA_CONTENEDOR` reanuda en `CLASIFICANDO`. Nueva opción `--puerto-fijo RUTA` que crea un enlace simbólico al pty (para que los scripts de prueba sepan la ruta). Teclas existentes se conservan; `r` usa la misma lógica que `RESTABLECER`.

- [ ] **Step 1: Tests** (con `Banco`): `test_emulador_arranca_en_pausa_y_restablecer` (tras `sup.comando({"cmd":"RESTABLECER"})` y avanzar, `sup.estado_esp32 == "ESPERA"`); `test_ciclo_completo_registra_pieza` (avanzar 6 s simulados → 1 pieza en la base, se vio un evento SSE `LECTURA` antes del `PIEZA`); `test_contenedor_lleno_y_vaciado` (capacidad 1, dos ciclos → `PAUSA_CONTENEDOR`; `VACIADO` → vuelve a avanzar); `test_restablecer_rechazado_en_espera` (alerta `RESTABLECER_RECHAZADO`).
- [ ] **Step 2:** correr → FALLAN. **Step 3:** implementar. **Step 4:** pruebas Pi PASAN (salvo `test_panel_y_estado`).
- [ ] **Step 5: Commit** `"Emulador: ciclo completo con estados, LECTURA y RESTABLECER"`

### Task 6: Base del panel: fuentes, tokens, API y modelo

**Files:**
- Create: `web/fuentes/` (Fraunces variable woff2 con ejes opsz,wght,SOFT; Figtree variable woff2; subconjunto latino; `OFL.txt` de cada una), `web/css/base.css`, `web/js/api.js`, `web/js/estado.js`, `web/js/textos.js`
- Test: `pruebas/panel_web/unit/estado.test.mjs`, `pruebas/panel_web/unit/textos.test.mjs`

**Interfaces:**
- Consumes: contrato de Task 4.
- Produces:
  - `textos.js`: `export const ESTADOS` = objeto `{PAUSA:{nombre,frase,tipo}, ...}` con los 10 estados del spec §5.3 (texto exacto de la tabla); `tipo` ∈ `"ciclo"|"espera"|"error"`; `export const CICLO` = `["PAUSA","ESPERA","LECTURA_NFC","CLASIFICANDO","LIBERA_INSPECCION","CONFIRMA_SALIDA","RETORNO"]`; `export function siguiente(estado) -> string|null` (dentro de `CICLO`, `RETORNO`→`ESPERA`; fuera del ciclo `null`); `export const CATEGORIA = {A:"Contenedor A", B:"Contenedor B", R:"Rechazo"}`.
  - `estado.js`: `export function crearModelo() -> Modelo`, `export function aplicarInstantanea(modelo, inst) -> Modelo` (reemplaza todo), `export function aplicarEvento(modelo, ev) -> Modelo` (puro, sin DOM; maneja `ESTADO`, `LECTURA`, `PIEZA`, `CONTENEDORES`, `ALERTA`, `ENLACE`, `ETIQUETAS`, `LATIDO`), `export function tiempoEnEstado(modelo, ahoraMs) -> segundos|null`, `export function contenedorLleno(modelo) -> "A"|"B"|"R"|null`, `export function casiLleno(cont) -> bool` (≥ 80 %). `Modelo` = `{conectado, enlaceOk, estado, estadoDesde, piezaActual, contenedores:{A:{contenido,capacidad},...}, piezas:[...ultimas 50], alertas:[...], etiquetas:[...]}`.
  - `api.js`: `export async function obtenerEstado()`, `export function escucharEventos(alEvento, alCambiarConexion) -> {cerrar()}` (EventSource a `/api/eventos`; al reconectar llama `alCambiarConexion(true)` y el llamador vuelve a pedir `obtenerEstado()`), `export async function enviarComando(cmd, extra={}) -> {ok, mensaje}`, más `registrarEtiqueta`, `borrarEtiqueta`, `reconocerAlerta` con los endpoints de `rpi/banda/servidor.py`.
  - `base.css`: `@font-face` locales, variables de la paleta (Global Constraints), escala tipográfica, reset, foco visible.

- [ ] **Step 1: Tests** (`node:test` + `assert`): `aplicarEvento` con `ESTADO` actualiza `estado` y `estadoDesde`; `LECTURA` llena `piezaActual`; `PIEZA` del mismo uid la limpia y agrega a `piezas` al inicio; `ESTADO ESPERA` limpia `piezaActual`; `aplicarInstantanea` tras eventos deja exactamente lo de la instantánea; `contenedorLleno` con `{A:{contenido:15,capacidad:15}}` → `"A"`; `casiLleno({contenido:12,capacidad:15})` → `true`; `siguiente("RETORNO") === "ESPERA"`; `siguiente("ERROR") === null`; cada clave de `ESTADOS` tiene `nombre` y `frase` no vacíos.
- [ ] **Step 2:** `node --test pruebas/panel_web/unit/` → FALLA. **Step 3:** implementar. **Step 4:** → PASA.
- [ ] **Step 5: Commit** `"Panel: fuentes locales, tokens, API y modelo con pruebas"`

### Task 7: Escena 3D simétrica

**Files:**
- Create: `web/js/escena.js`, `web/css/escena.css`
- Test: `pruebas/panel_web/unit/escena.test.mjs`

**Interfaces:**
- Produces: `export function crearEscena(svgContenedor) -> {actualizar(vista)}` donde `vista = {estado, categoriaPieza:"A"|"B"|"R"|null, contenedores, enMarcha:bool}`; funciones puras exportadas para pruebas: `posicionPieza(estado) -> "oculta"|"lector"|"compuerta"`, `anguloAletas(estado, categoria) -> "centro"|"A"|"B"` (`CLASIFICANDO`..`CONFIRMA_SALIDA` con categoría → hacia esa categoría; R y resto → centro), `cubosVisibles(contenido, capacidad) -> int` (mín(contenido, capacidad)).
- Geometría: reproducir la escena de la tarjeta **P** de `$MOCK` (perspectiva simétrica de `$GEN/scene_klm.py` + `patch_nop.py`): partes estáticas pueden quedar como SVG fijo generado una vez (guardar el script generador en `web/herramientas/generar_escena.py` si se usa); pieza, aletas y cubos son dinámicos. Sin texto dentro del SVG. Colores solo por variables CSS. Banda animada solo si `enMarcha` (`ESPERA`, `LIBERA_INSPECCION`, `CONFIRMA_SALIDA`, `RETORNO`).

- [ ] **Step 1: Tests**: `posicionPieza("ESPERA")==="oculta"`, `posicionPieza("LECTURA_NFC")==="lector"`, `posicionPieza("CONFIRMA_SALIDA")==="compuerta"`; `anguloAletas("CLASIFICANDO","A")==="A"`, `anguloAletas("CLASIFICANDO","R")==="centro"`, `anguloAletas("ESPERA","A")==="centro"`; `cubosVisibles(20,15)===15`.
- [ ] **Step 2–4:** FALLA → implementar → PASA.
- [ ] **Step 5: Commit** `"Panel: escena 3D simétrica dinámica"`

### Task 8: Vista de presentación

**Files:**
- Create: `web/index.html`, `web/css/presentacion.css`, `web/js/presentacion.js`, `web/favicon.svg` (cubo simple en `--signal`)
- Modify: `rpi/tests/test_servidor.py` solo si la prueba depende de un texto que cambió (debe volver a pasar `test_panel_y_estado`)

**Interfaces:**
- Consumes: Tasks 6 y 7.
- Layout y textos: spec §5.3 y tarjeta **P** de `$MOCK` (misma composición simétrica, tamaños relativos con `cqw`/`vw` para 16:9). Incluye banner «Sin conexión con la banda» (en `--danger`) cuando `conectado` o `enlaceOk` es falso, y atenúa la escena. «Tiempo en este estado» se refresca cada 200 ms con `tiempoEnEstado`. Pieza actual: `nombre` o «Sin registro» (motivo `NO_REGISTRADA`) o «Sin lectura» (`SIN_LECTURA`). Enlace discreto «Operación» (esquina, no interfiere con la proyección).

- [ ] **Step 1:** `cd rpi && python3 -m unittest discover -s tests -t .` → TODAS PASAN (incluida `test_panel_y_estado`).
- [ ] **Step 2: Captura**: levantar `python3 rpi/emulador_esp32.py --puerto-fijo /tmp/esp32emu` y `python3 rpi/servidor.py --puerto /tmp/esp32emu --db /tmp/banda-prueba.db --http 8091`; con Playwright a 1920×1080 pulsar nada, enviar `POST /api/comando {"cmd":"RESTABLECER"}`, esperar `LECTURA_NFC`, capturar `index.html`. Comparar a ojo con la tarjeta P de `$MOCK`: simetría, sin texto sobre la escena, nada encimado, fuentes Fraunces/Figtree cargadas (verificar `document.fonts.check('700 40px Fraunces')`), red sin peticiones externas.
- [ ] **Step 3: Commit** `"Panel: vista de presentación"`
- [ ] **Step 4:** el orquestador muestra la captura al usuario antes de seguir con la Task 9.

### Task 9: Vista de operación

**Files:**
- Create: `web/operacion.html`, `web/css/operacion.css`, `web/js/operacion.js`

**Interfaces:**
- Consumes: Tasks 6 y API de `rpi/banda/servidor.py`.
- Contenido y reglas: spec §5.4. Botón principal: si `contenedorLleno(m)` → «Vaciar contenedor X» (envía `VACIADO`); si `estado ∈ {PAUSA}` → «Arrancar»; si `estado ∈ {ERROR, EMERGENCIA}` → «Restablecer»; en otro caso deshabilitado con texto «En marcha». «Paro de emergencia» siempre visible (confirmación con `<dialog>`), envía `PARO`. Con `enlaceOk` falso, todos los botones que envían al ESP32 se deshabilitan con la razón visible. Respuestas: mensaje breve con el mismo verbo («Contenedor A vaciado», «Arranque enviado»). Alertas `RESTABLECER_RECHAZADO` se muestran junto al botón principal. Una columna < 900 px, dos columnas ≥ 900 px.

- [ ] **Step 1:** capturas Playwright a 1440×900 y 390×844 con el emulador (como Task 8): sin desbordes horizontales (`document.documentElement.scrollWidth <= innerWidth`), foco visible al tabular.
- [ ] **Step 2: Commit** `"Panel: vista de operación"`

### Task 10: Prueba de punta a punta con Playwright

**Files:**
- Create: `pruebas/panel_web/e2e.mjs`, `pruebas/panel_web/correr.sh`, `pruebas/panel_web/README.md` (corto: requisitos y cómo correr)

**Interfaces:**
- `correr.sh` levanta emulador (`--intervalo 3 --puerto-fijo` en una carpeta temporal) y servidor (`--http 8091`, base temporal), ejecuta `e2e.mjs`, guarda capturas en `pruebas/panel_web/capturas/` (ignoradas por git) y apaga ambos procesos aunque falle.

- [ ] **Step 1: Escribir `e2e.mjs`** con estos casos (cada uno imprime `ok`/`FALLA` y el script sale con código ≠ 0 si alguno falla):
  1. Presentación muestra «Pausa»; en operación, «Arrancar» → presentación pasa a «Esperando pieza» en ≤ 3 s.
  2. Durante un ciclo se ve «Leyendo etiqueta» y el panel de pieza actual con UID; al terminar, el conteo del contenedor sube en 1.
  3. Recargar la presentación a mitad de ciclo: el estado coincide con `/api/estado` y «Tiempo en este estado» no reinicia a 0.0 (≥ al valor previo − 0.3 s).
  4. Contenedor lleno: `CAPACIDAD` de R a 1 desde operación; tras llenarse, aparece «Vaciar contenedor Rechazo» y no «Arrancar»; al pulsarlo el ciclo sigue.
  5. Paro de emergencia → «Emergencia» en presentación; «Restablecer» → «Esperando pieza».
  6. Matar el servidor → banner «Sin conexión con la banda» en ≤ 5 s; relanzarlo → desaparece y el estado vuelve.
  7. Ninguna petición a dominios externos (`page.on('request')`).
- [ ] **Step 2:** `bash pruebas/panel_web/correr.sh` → todos `ok`. Corregir en las tareas 6–9 lo que falle (commits propios).
- [ ] **Step 3: Commit** `"Pruebas: panel web de punta a punta con Playwright y el emulador"`

### Task 11: Sketches de `pruebas/` alineados

**Files:**
- Delete: `pruebas/ir_test/`
- Modify: `pruebas/integracion_test/esp32_integracion_test/esp32_integracion_test.ino`, `pruebas/integracion_test/rpi/rpi_integracion_test.py`, `pruebas/ultrasonico_test/ultrasonico_test.ino`, `pruebas/servo_test/servo_test.ino`, `pruebas/motor_test/motor_test.ino`, `pruebas/indicadores_test/indicadores_test.ino`, `pruebas/nfc_test/nfc_test.ino`, `pruebas/uart_test/esp32_uart_test/esp32_uart_test.ino`, `pruebas/uart_test/rpi/rpi_uart_test.py`
- Create: `pruebas/verificar_constantes.py`

- [ ] **Step 1: `verificar_constantes.py`**: lee `#define`/`const` de `firmware/banda_clasificadora/config.h` y de cada sketch, compara las constantes con el mismo nombre (pines, umbrales, tiempos, PWM, servo) e imprime las diferencias; sale con código 1 si hay alguna. Correrlo → lista las diferencias actuales (p. ej. umbral 8.0 vs 5.0).
- [ ] **Step 2: Alinear**: valores iguales a `config.h` con comentario «igual que config.h»; `integracion_test` con LATIDO de 4 campos, nombres de estado reales, `ATASCO_MS 5000`, comando `RESTABLECER`, sin referencia a `web/js/simulador.js`; `rpi_integracion_test.py` importa `banda.protocolo` agregando `rpi/` a `sys.path` relativo a `__file__` y borra su checksum/mapa de alertas propios; `uart_test` usa tramas `cuerpo*HH` (p. ej. `LATIDO`/`VIVO`) en vez de PING/PONG; quitar esperas largas en `setup` de `servo_test` y `motor_test` (pasar a pasos por Monitor Serial o `millis()`).
- [ ] **Step 3: Verificar**: `python3 pruebas/verificar_constantes.py` → «Sin diferencias»; compilar cada sketch con `arduino-cli compile --fqbn esp32:esp32:esp32 <carpeta>` → sin errores; `python3 -m py_compile` de los dos scripts Python.
- [ ] **Step 4: Commit** `"Pruebas: sketches alineados con el firmware final y verificador de constantes"`

### Task 12: Documentación nueva

**Files:**
- Create/Rewrite: `README.md`, `docs/hardware.md`, `docs/maquina-de-estados.md`, `docs/protocolo-uart.md`, `docs/panel-web.md`, `docs/pruebas.md`, `docs/demo.md`, `firmware/README.md`, `rpi/README.md`, `pruebas/README.md`, `pruebas/integracion_test/README.md`; borrar `web/README.md` si existe uno viejo
- Fix: `rpi/banda.service` (rutas del worktree final con comentario de qué editar: usuario, carpeta del repo, puerto)

- [ ] **Step 1:** el implementador **carga la skill `repo-docs`** y la sigue. Fuentes de verdad: el código de esta rama (`config.h`, `.ino`, `protocolo.*`, `supervisor.py`, `servidor.py`, `web/`). `docs/historico/` solo como contexto, nunca como fuente de datos. Contenido por archivo: spec §9. `docs/demo.md`: lista de verificación del viernes (encender en orden, comprobar enlace, abrir `http://<ip-pi>:8080/` en el proyector y `/operacion.html` en laptop/celular, registrar etiquetas, prueba de una pieza por contenedor, qué hacer si falla el enlace o la red). **Sin plan B de simulación**: el usuario hará la prueba real con el sistema montado el 26-nov y la demo es con hardware; el emulador se documenta solo en `docs/pruebas.md` como herramienta de pruebas automáticas.
- [ ] **Step 2: Verificar**: todos los enlaces relativos entre `.md` resuelven (script corto o `grep` + `test -e`); ninguna mención de IR, OLED, botón de paro, botón Restablecer, `web2`, `Triar` fuera de `docs/historico/` (`grep -rniE "FC-51|OLED|bot[oó]n (de paro|restablecer)|web2|triar" --include=*.md . | grep -v historico` → vacío); los pines de `docs/hardware.md` coinciden con `config.h`.
- [ ] **Step 3: Commit** `"Documentación nueva escrita contra el código vigente"`

### Task 13: Verificación final

- [ ] **Step 1:** correr todas las suites (firmware, compilación del firmware y sketches, Pi, JS, `correr.sh` de Playwright). Todo pasa.
- [ ] **Step 2:** revisión de toda la rama (`superpowers:requesting-code-review`) y aplicar correcciones.
- [ ] **Step 3:** el orquestador muestra al usuario capturas de ambas vistas y el resumen; **no** hace push.
