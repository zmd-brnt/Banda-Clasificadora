# Diseño: panel web en vivo, documentación nueva y optimización del código

Fecha: 2026-11-25. Presentación al profesor: **viernes 27-nov-2026**.
Proyecto: banda clasificadora por etiqueta NFC (Equipo 07, Fundamentos de Sistemas Embebidos, FI-UNAM).

## 1. Intención

El equipo presentará la banda física en vivo al profesor. Se necesita:

1. **Una página web** servida por la Raspberry Pi que refleje en tiempo real lo que hace la banda real, proyectada
   en el salón (vista de presentación), y una pestaña aparte para operar la banda (vista de operación).
2. **Documentación nueva**, escrita desde cero contra el código actual, para reemplazar los documentos
   "parchados" que mezclan información obsoleta (IR, OLED, botón de paro, un servo) con la actual.
3. **Código ajustado y optimizado**: firmware final, servidor de la Pi y sketches de `pruebas/`, alineados entre sí.

Éxito: el viernes la banda arranca desde la web, la pantalla proyectada muestra cada pieza leída, clasificada y
contada sin intervención, y cualquier documento del repo es verdadero respecto al código.

## 2. Decisiones del usuario (no reabrir)

| Tema | Decisión |
|---|---|
| Documentos históricos (`Avance2…`, `plan-24-noviembre`, `plan-de-trabajo-equipo`, `Junta15Nov`) | Archivar en `docs/historico/` sin modificar |
| Pruebas desalineadas | Alinear con el firmware y borrar las obsoletas (`ir_test`) |
| Dónde corre la web | Servida por la Raspberry Pi (carpeta `web/`), usa la API y SSE existentes |
| Botón físico Restablecer (GPIO36) | **Se elimina** |
| Arranque / restablecer | Nuevo comando `RESTABLECER` Pi→ESP32 y botón «Arrancar / Restablecer» en la web; `r` del Monitor Serial sigue |
| Tecnología web | HTML + CSS + JS sin compilación (opción A) |
| Vista de operación | Pestaña/página aparte de la de presentación |
| Diseño de presentación | Simétrico (mockup «J» → «P» en `.superpowers/brainstorm/…/content/estilo-presentacion-v6.html`, tarjeta P) |
| Paleta | «L. Logística y cartón» (§5.2) |
| Tipografía | Fraunces (títulos, numerales) + Figtree (texto) |
| Estados | Nombres sencillos + una frase que explica qué pasa |

## 3. Objetivos, no-objetivos, anti-objetivos

**Objetivos**
- Vista de presentación a pantalla completa 16:9 que se lee desde el fondo del salón.
- Vista de operación usable desde laptop o celular en la misma red.
- Funciona **sin internet** (fuentes y todo recurso dentro del repo).
- Un solo origen de verdad por tema en la documentación.

**No-objetivos**
- Autenticación de usuarios, HTTPS, despliegue en la nube.
- Reescribir la arquitectura del firmware o del supervisor (se ajusta, no se rehace).
- Framework web, Node o paso de compilación en la Pi.

**Anti-objetivos** (fallaría aunque "funcione")
- La pantalla muestra algo que la banda no está haciendo (estado inventado o desfasado).
- Texto encima de la escena 3D (el usuario lo rechazó).
- Documentos nuevos que vuelvan a mezclar hardware eliminado con el actual.
- Romper el protocolo entre ESP32 y Pi sin actualizar ambos lados, los tests y `docs/protocolo-uart.md`.

## 4. Enfoques considerados (web)

| Enfoque | Ventaja | Costo | Elegido |
|---|---|---|---|
| A. HTML/CSS/JS estáticos en `web/` servidos por el servidor existente | Sin compilación, sin Node en la Pi, funciona offline | Hay que ordenar el JS en módulos a mano | **Sí** |
| B. React/Svelte con Vite | Componentes ordenados | Node + build; más piezas que pueden fallar el viernes | No |
| C. Un solo `index.html` | Trivial de copiar | Dos vistas en un archivo se vuelve inmantenible | No |

## 5. Panel web

### 5.1 Estructura de archivos

```
web/
  index.html          vista de presentación (proyector)
  operacion.html      vista de operación
  css/base.css        tokens (variables de color, tipografía), reset, @font-face
  css/presentacion.css
  css/operacion.css
  js/api.js           fetch /api/estado, conexión SSE /api/eventos con reconexión, POST de comandos
  js/estado.js        modelo en el navegador: estado actual, pieza actual, contenedores, historial
  js/escena.js        escena 3D simétrica en SVG (proyección + partes dinámicas)
  js/presentacion.js  enlaza modelo → DOM de la vista de presentación
  js/operacion.js     enlaza modelo → DOM de la vista de operación
  fuentes/            Fraunces y Figtree en woff2 (subconjunto latino), con su licencia OFL
```

`rpi/servidor.py` debe apuntar por defecto a `../web` (hoy apunta a una carpeta que no existe).

### 5.2 Tokens visuales

Variables CSS (los nombres pueden ajustarse, los valores no sin confirmar con el usuario):

| Variable | Valor | Uso |
|---|---|---|
| `--bg` | `#E8DCC4` | fondo y piso de la escena (kraft claro) |
| `--panel` | `#2A2522` | paneles laterales, superficies oscuras (goma de banda) |
| `--ink` | `#2A2522` | texto sobre fondo claro |
| `--on-panel` | `#F3EBDD` | texto sobre paneles |
| `--steel` | `#8C6B47` | caras iluminadas del 3D (cartón) |
| `--muted` | `#8A8178` | texto secundario (oscurecer hacia `--ink` si no llega a 4.5:1 sobre `--bg`) |
| `--signal` | `#2D46E0` | lo que está pasando ahora: pieza actual, estado activo, brillo |
| `--ok` | `#3E9C6B` | enlace activo, banda en marcha |
| `--warn` | `#E9A23B` | pausa, contenedor casi lleno (≥ 80 % de capacidad), contenedor lleno |
| `--danger` | `#D2452E` | error, emergencia, enlace caído |

Texto sobre `--signal`: claro (`--on-panel`). Sombras teñidas de `--panel`. Animaciones sutiles (banda, pulso de la
pieza) desactivadas con `prefers-reduced-motion`. Prohibido: etiquetas en monoespaciada, cejas en MAYÚSCULAS,
«→» en botones, separadores con punto medio.

### 5.3 Vista de presentación (`index.html`)

Composición estrictamente simétrica (ver mockup P):

```
                 Banda clasificadora
      [● Enlace con ESP32: activo] [● Banda en marcha]
 ┌ Estado ─────────┐   ┌──── escena 3D ────┐   ┌ Pieza actual ───┐
 │ Leyendo         │   │  arco RC522       │   │ Engrane 1       │
 │ etiqueta        │   │  banda + pieza    │   │ UID …  Cat. A   │
 │ frase explicada │   │  compuerta en V   │   │ Últimas piezas  │
 │ Siguiente: …    │   │ [A] [Rechazo] [B] │   │  …              │
 │ Tiempo: 0.8 s   │   │  7     2     4    │   │                 │
 │ Paso 3 de 7     │   │  de 15 de 15 de 15│   │                 │
 └─────────────────┘   └───────────────────┘   └─────────────────┘
 Ciclo normal: Pausa ✓ – Espera ✓ – [Leyendo etiqueta] – Clasificando – …   Casos especiales: Contenedor lleno · Error · Emergencia
```

- **Escena 3D**: perspectiva simétrica (banda que viene del fondo hacia el frente, arco del lector a mitad,
  compuerta de dos aletas delgadas al final, tres contenedores en fila: A izquierda, Rechazo centro, B derecha).
  **Ningún texto encima de la escena.** Partes dinámicas:
  - pieza (cubo en `--signal` con brillo): visible solo mientras hay una pieza en proceso; su posición depende del
    estado (bajo el lector en `LECTURA_NFC`/`CLASIFICANDO`, avanzando hacia la compuerta en
    `LIBERA_INSPECCION`/`CONFIRMA_SALIDA`);
  - aletas de la compuerta: centradas en reposo; inclinadas hacia el contenedor de la categoría durante
    `CLASIFICANDO` → `CONFIRMA_SALIDA`;
  - cubos apilados en cada contenedor = `CONTENEDORES` (hasta la capacidad);
  - la banda se anima solo cuando el motor está en marcha (estados de movimiento).
- **Conteos** bajo cada contenedor: numeral grande, «de N», barra de llenado con marca al 80 % en `--warn`.
- **Panel Estado**: nombre sencillo, frase explicativa, «Siguiente», «Tiempo en este estado» (calculado en el
  navegador desde el último `ESTADO`), «Paso n de 7 del ciclo» (solo estados del ciclo normal).
- **Panel Pieza actual**: nombre registrado (o «Sin registro»), UID, categoría; debajo las últimas 3 piezas.
- **Tira de estados**: ciclo normal en orden + casos especiales aparte; el actual resaltado en `--signal`; los
  ya recorridos en el ciclo marcados; `PAUSA_CONTENEDOR` en `--warn`, `ERROR`/`EMERGENCIA` en `--danger`.
- **Sin enlace** (SSE caído o `ENLACE_CAIDO`): banner en `--danger` «Sin conexión con la banda» y la escena se
  atenúa; nunca se muestran datos viejos como si fueran actuales.

Nombres y frases de estado (el constructor puede pulir la redacción, no el significado):

| Estado firmware | Nombre en pantalla | Frase |
|---|---|---|
| `PAUSA` | Pausa | La banda está detenida. Pulsa «Arrancar» para empezar. |
| `ESPERA` | Esperando pieza | La banda avanza y espera que llegue una pieza al lector. |
| `LECTURA_NFC` | Leyendo etiqueta | La banda se detuvo y el lector está leyendo la etiqueta de la pieza. |
| `CLASIFICANDO` | Clasificando | La compuerta se mueve hacia el contenedor que le toca a la pieza. |
| `LIBERA_INSPECCION` | Liberando | La banda arranca y la pieza sale del lector. |
| `CONFIRMA_SALIDA` | Confirmando salida | Se espera que la pieza pase por el sensor de salida. |
| `RETORNO` | Retorno | La compuerta vuelve al centro para la siguiente pieza. |
| `PAUSA_CONTENEDOR` | Contenedor lleno | Un contenedor llegó a su capacidad. Vacíalo para continuar. |
| `ERROR` | Error | Algo falló (atasco o pieza perdida). Retira la pieza y restablece. |
| `EMERGENCIA` | Emergencia | Paro de emergencia. La banda está detenida. |

### 5.4 Vista de operación (`operacion.html`)

Mismo sistema visual, diseño de una columna que funcione en celular y dos columnas en laptop. Llamada del
constructor dentro de este sistema; se muestra captura al usuario antes de cerrar.

- Barra superior: estado actual, enlace con ESP32, enlace a la vista de presentación.
- Controles: **Arrancar / Restablecer** (habilitado en `PAUSA`, `ERROR`, `EMERGENCIA`, `PAUSA_CONTENEDOR`),
  **Paro de emergencia** (siempre visible, en `--danger`, con confirmación).
- Contenedores: contenido/capacidad, **Vaciar** y edición de capacidad.
- Alertas: lista con nivel, hora, mensaje y **Reconocer**.
- Etiquetas: tabla UID / nombre / categoría, registrar y eliminar.
- Historial: últimas piezas y **Descargar CSV**.
- Cada botón dice lo que hace y confirma con el mismo verbo («Vaciar contenedor A» → «Contenedor A vaciado»).

## 6. Cambios de protocolo y firmware

1. **Quitar el botón Restablecer**: borrar `BotonRestablecer`, `PIN_RESTABLECER` (GPIO36 queda libre) y su uso en
   `setup`/`loop`.
2. **Nuevo comando Pi→ESP32 `RESTABLECER`** *(llamada del diseñador)*: arranca desde `PAUSA` y sale de
   `ERROR`/`EMERGENCIA`, con las mismas condiciones de seguridad que hoy tiene `restablecer()` (no restablece si
   hay una pieza frente a un sensor). **Cambio respecto al código actual:** en `PAUSA_CONTENEDOR` ya **no** vacía
   el contenedor (hoy el botón lo hacía como "vaciado local"); vaciar es siempre una acción explícita (`VACIADO,cat`
   desde la web o un comando del Monitor Serial). La tecla `r` del Monitor Serial se comporta igual que
   `RESTABLECER`. En `PAUSA_CONTENEDOR` la web muestra «Vaciar contenedor X» en lugar de «Arrancar».
   - Si se rechaza, el ESP32 responde `ALERTA,RESTABLECER_RECHAZADO,<motivo>` (p. ej. `PIEZA_PRESENTE`,
     `ESTADO`); la web lo muestra como aviso. Si se acepta, el siguiente `ESTADO` es la confirmación. Sin reintentos
     automáticos.
   - Alertas `ARRANQUE` y `RESTABLECIDO` llevan detalle de origen: `PANEL` (comando UART) o `MONITOR` (Serial).
     Actualizar `describir_alerta` en `protocolo.py`.
   - Agregar en `protocolo.cpp/.h`, `protocolo.py`, `supervisor.comando` y `POST /api/comando {"cmd":"RESTABLECER"}`.
     El paro de la web usa el comando `PARO` existente.
3. **Nuevo mensaje ESP32→Pi `LECTURA,uid,cat,motivo`** *(llamada del diseñador)* (informativo, sin ACK, no se
   guarda como pieza): se envía **siempre** al terminar la lectura NFC, también si falla (`uid` = `-`,
   `cat` = `R`, `motivo` = `SIN_LECTURA`) o si la etiqueta no está registrada (`cat` = `R`,
   `motivo` = `NO_REGISTRADA`); mismos formatos de campo que `PIEZA`. La Pi lo publica por SSE con el nombre de la
   etiqueta y lo guarda en memoria como `pieza_actual` dentro de `instantanea()`, para que una página abierta a mitad
   de ciclo sepa qué pieza está en proceso. La pieza actual se limpia al llegar su `PIEZA` o al entrar a
   `ESPERA`/`PAUSA`/`ERROR`/`EMERGENCIA`. `PIEZA` sigue siendo el registro confiable.
4. **Menos escrituras en flash**: hoy se reescribe el blob de pendientes (~640 B) en NVS en cada `PIEZA` y cada
   `ACK`. Guardar solo al agregar un evento; al recibir `ACK` no escribir (un reinicio puede reenviar eventos ya
   confirmados y la Pi ya descarta duplicados con `ACK`). Documentar el compromiso.
5. Limpieza: números mágicos a `config.h` (incluido el `115200` literal → `UART_BAUD`), código muerto
   (`RETARDO_PARO_MS`, `Ultrasonicos::mediciones` si no se usa), verificar `prefs.begin`.
6. Pruebas en PC (`firmware/test/test_logica.cpp`): cubrir `RESTABLECER` y el formato de `LECTURA`.

## 7. Servidor de la Raspberry Pi

- `RESTABLECER` y `LECTURA` como en §6.
- `instantanea()` agrega `estado_desde` (hora en que la Pi recibió el último `ESTADO`) y `pieza_actual`, para que
  «Tiempo en este estado» y la pieza en curso sean correctos al recargar la página. Al reconectar el SSE, la web
  vuelve a pedir `/api/estado` y reemplaza su modelo completo.
- Contenedor lleno: la web lo deduce de `CONTENEDORES` (contenido ≥ capacidad) y de `ALERTA,CONTENEDOR_LLENO,cat`.
- Con el enlace caído, la vista de operación deshabilita los botones que envían comandos al ESP32.
- Validar `Content-Length` (rechazar negativo o > 64 KiB); `do_DELETE` consume el cuerpo.
- `instantanea()`: no enviar 5000 piezas en cada `/api/estado`; limitar a las últimas ~50 (el historial completo
  queda en el CSV).
- Quitar `tabla_sync()` duplicado y parámetros `ahora` sin uso; quitar el `time.sleep(0.3)` de parche si su causa
  se puede resolver.
- Carpeta web por defecto `../web`; `banda.service` con rutas correctas y comentario de qué editar.
- `test_servidor.py` vuelve a pasar con la carpeta `web/` real.
- Se mantiene sin autenticación y escuchando en `0.0.0.0` (necesario para abrir desde otra máquina); se documenta
  como límite conocido.

## 8. Pruebas (`pruebas/`)

- Borrar `ir_test/`.
- `integracion_test`: mismo protocolo que el firmware final (LATIDO de 4 campos, nombres de estado reales,
  `ATASCO_MS` 5000, `RESTABLECER`). El script de la Pi reutiliza `rpi/banda/protocolo.py` (agregando la carpeta
  `rpi/` a `sys.path` de forma relativa al propio archivo) en lugar de copiar el checksum y el mapa de alertas.
- Los sketches de Arduino **no** incluyen `config.h` por ruta relativa (el IDE de Arduino copia el sketch a otra
  carpeta y la ruta se rompe): copian los valores con el comentario «igual que `config.h`», y un script corto
  (`pruebas/verificar_constantes.py`) compara esos valores contra `config.h`.
- `ultrasonico_test`: umbral 5.0 cm como `config.h`; mantener lectura sin bloquear donde sea posible.
- `servo_test`, `motor_test`, `indicadores_test`, `nfc_test`: mismos pines y constantes que `config.h`, quitar
  esperas largas innecesarias en `setup`.
- `uart_test`: queda como prueba de cableado, usando el formato de trama real (`cuerpo*HH`).
- **Prueba del panel con Playwright** (en la PC de desarrollo): levanta el servidor con `rpi/emulador_esp32.py`,
  abre ambas vistas, verifica que un ciclo de pieza actualice estado, pieza actual y conteos, que «Arrancar»
  envíe `RESTABLECER`, y guarda capturas a 1920×1080 y 390×844. Ubicación: `pruebas/panel_web/`.

## 9. Documentación nueva (con la skill `repo-docs`)

Todo documento se escribe desde cero comprobando cada dato contra el código. Un tema, un archivo.

```
README.md                  qué es, diagrama de bloques, inicio rápido, mapa del repo
docs/hardware.md           componentes, alimentación, pinout (desde config.h), cableado
docs/maquina-de-estados.md estados, transiciones, tiempos (desde el .ino y config.h)
docs/protocolo-uart.md     tramas en ambos sentidos, alertas, reglas de recuperación (incluye RESTABLECER y LECTURA)
docs/panel-web.md          vistas, API HTTP/SSE, cómo abrir el panel en la demo
docs/pruebas.md            orden de pruebas por módulo, pruebas automáticas y cómo correrlas
docs/demo.md               lista de verificación para el día de la presentación
docs/historico/            Avance2, plan-24-noviembre, plan-de-trabajo-equipo, Junta15Nov y las versiones
                           anteriores de conexiones/protocolo/máquina de estados (sin modificar)
firmware/README.md, rpi/README.md, pruebas/README.md   cortos: cómo compilar/correr y enlace a docs/
```

Como el proyecto **no es un repositorio git**, los documentos que se reescriben se mueven a `docs/historico/` en vez
de borrarse, para no perder información. Los valores marcados `[PROVISIONAL]` en `config.h` se documentan como
provisionales.

## 10. Orden de trabajo (prioridad por la fecha)

1. Firmware + Pi: `RESTABLECER`, `LECTURA`, quitar botón; tests pasan.
2. Panel web (presentación, luego operación) + prueba Playwright con el emulador.
3. Documentación nueva + archivo histórico.
4. Optimización restante (NVS, servidor, sketches de pruebas).

## 11. Lo que queda al constructor

- Forma exacta de generar la escena (portar la proyección del generador Python a JS o pregenerar las partes
  estáticas en SVG y animar solo pieza, aletas y cubos).
- Diseño fino de la vista de operación dentro del sistema visual.
- Redacción final de textos de interfaz respetando §5.3.
- Subconjunto de fuentes y su carga.

## 12. Riesgos conocidos

- Nada se ha probado aún con el ESP32 real conectado a la Pi; el panel se valida con el emulador.
- `LECTURA` y `RESTABLECER` cambian el protocolo dos días antes de la demo: deben probarse con el emulador
  actualizado y, en cuanto sea posible, con el hardware.
- Valores `[PROVISIONAL]` de tiempos y umbrales siguen sin medirse en la banda real.
