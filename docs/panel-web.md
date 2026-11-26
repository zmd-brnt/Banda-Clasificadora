# Panel web

El servidor de la Raspberry Pi ([`rpi/servidor.py`](../rpi/servidor.py)) sirve la carpeta [`web/`](../web/index.html) y una API HTTP. El panel funciona sin internet: las fuentes (Fraunces y Figtree) y todo el código van en `web/`. No hay usuarios ni contraseñas; cualquiera en la red puede operar la banda, así que úsalo solo en una red de confianza.

## 1. Vistas

| Vista | Dirección | Para qué |
| --- | --- | --- |
| Presentación | `http://<ip-pi>:8080/` | Proyector: escena animada de la banda, estado en palabras, pieza actual, últimas piezas y contenedores. Solo se mira, no tiene controles |
| Operación | `http://<ip-pi>:8080/operacion.html` | Laptop o celular: controles, contenedores, alertas, etiquetas e historial |

Las dos vistas se enlazan entre sí (**Operación** en la presentación, **Ver presentación** en la operación).

### Presentación

Muestra el estado actual con su frase, el paso dentro del ciclo, el tiempo en el estado, la pieza en curso (nombre, UID y categoría), las tres últimas piezas y el llenado de cada contenedor. La escena anima la pieza, la compuerta y los contenedores según los eventos reales del ESP32.

### Operación

| Zona | Qué hace |
| --- | --- |
| Barra superior | Estado actual, estado del enlace con el ESP32 y enlace a la presentación |
| Botón principal | **Arrancar** en `PAUSA`; **Restablecer** en `ERROR` y `EMERGENCIA`; **Vaciar <categoría>** (por ejemplo «Vaciar Contenedor A») si hay un contenedor lleno; **En marcha** (deshabilitado) en el resto. Arrancar y Restablecer envían el comando `RESTABLECER` |
| Paro de emergencia | Siempre habilitado, con diálogo de confirmación. Envía `PARO`. Si no hay enlace avisa que puede no llegar, pero permite intentarlo |
| Contenedores | Contenido y capacidad de cada uno, **Vaciar <categoría>** y **Cambiar capacidad** (entero de 1 a 999) |
| Alertas | Lista con nivel y hora, y **Reconocer** |
| Etiquetas | Registro de UID, nombre y categoría; **Usar UID de la última lectura** (aparece tras una lectura NFC) copia el UID leído por el ESP32; tabla con eliminación con confirmación |
| Historial | Últimas piezas y **Descargar CSV** (historial completo) |

Cada botón confirma con el mismo verbo («Vaciar Rechazo» da «Rechazo vaciado»). Mientras no se puedan enviar comandos al ESP32 (sin servidor, sin datos actuales o con el enlace caído) los botones que escriben se deshabilitan y se muestra el motivo; el paro de emergencia sigue habilitado. Si el ESP32 rechaza un restablecimiento (`RESTABLECER_RECHAZADO`) se muestra el motivo bajo el botón.

### Qué pasa cuando algo falla

La presentación muestra el aviso **Sin conexión con la banda** y atenúa los datos cuando falla cualquiera de estas tres cosas: el navegador perdió el flujo de eventos (SSE) del servidor, el servidor perdió el enlace UART con el ESP32 (sin tramas en 3 s) o el navegador no consiguió una instantánea actual (`/api/estado`). Nunca muestra datos viejos como actuales. Al volver el flujo, la vista pide de nuevo la instantánea y reemplaza su modelo completo; reintenta cada 2 s si el servidor no responde.

## 2. API HTTP

Todas las rutas las atiende [`rpi/banda/servidor.py`](../rpi/banda/servidor.py).

| Método y ruta | Uso |
| --- | --- |
| `GET /` y archivos de `web/` | Páginas, estilos, scripts y fuentes |
| `GET /api/estado` | Instantánea completa en JSON |
| `GET /api/eventos` | Eventos en vivo (Server-Sent Events) |
| `GET /api/historial.csv` | Historial completo para el reporte |
| `POST /api/comando` | `{"cmd": "SYNC" \| "VACIADO" \| "CAPACIDAD" \| "PARO" \| "RESTABLECER", ...}` |
| `POST /api/etiquetas` | `{"uid", "nombre", "categoria"}`: registra o actualiza y envía `SYNC` al ESP32 |
| `DELETE /api/etiquetas/<uid>` | Elimina la etiqueta y envía `SYNC` |
| `POST /api/alertas/reconocer` | Marca todas las alertas como reconocidas |

Ejemplos de `POST /api/comando`: `{"cmd":"RESTABLECER"}`, `{"cmd":"PARO"}`, `{"cmd":"VACIADO","categoria":"A"}`, `{"cmd":"CAPACIDAD","categoria":"A","capacidad":20}`. La respuesta es `{"ok": true, "mensaje": "enviado"}`; si el enlace está caído el mensaje avisa que el comando puede no llegar, y si el comando es inválido responde 400. Los cuerpos admiten hasta 64 KiB. Todo `POST` debe llevar `Content-Type: application/json`; con otro tipo (o sin él) el servidor responde 415 sin leer el cuerpo, para que un formulario de otra página no pueda mandar comandos.

### Instantánea (`/api/estado`)

| Campo | Contenido |
| --- | --- |
| `enlace_ok`, `modo` | Si la Pi recibe tramas del ESP32; `modo` es siempre `uart` |
| `estado`, `estado_desde` | Último `ESTADO` y hora (ms) en que la Pi lo recibió |
| `servidor_ahora` | Hora del servidor, para compensar la diferencia de relojes |
| `pieza_actual` | Última `LECTURA` sin su `PIEZA`, o `null` |
| `version_tabla`, `version_esp32` | Versión de la tabla en la base de datos y la que reporta el ESP32 |
| `pendientes` | Eventos sin `ACK` en el ESP32 |
| `etiquetas`, `contenedores`, `alertas` | Tabla maestra, contenido y capacidad, alertas |
| `piezas` | Las últimas 50 piezas (el historial completo va en el CSV) |
| `stats` | Contadores de tramas, inválidas, piezas, duplicados y reenvíos pedidos |

### Eventos (`/api/eventos`)

Cada evento es un objeto JSON con `tipo` y `ts`: `PIEZA`, `LECTURA`, `LATIDO`, `ESTADO`, `ALERTA`, `CONTENEDORES`, `ENLACE` (cambia el enlace con el ESP32) y `ETIQUETAS` (cambió la tabla maestra). El servidor envía un comentario `: ping` cada 15 s para mantener viva la conexión.

## 3. Archivos de `web/`

| Archivo | Contenido |
| --- | --- |
| `index.html`, `operacion.html` | Las dos vistas |
| `js/api.js` | Llamadas al servidor |
| `js/conexion.js` | Instantánea inicial, eventos en vivo y reintentos |
| `js/estado.js` | Modelo de datos y su actualización con cada evento |
| `js/textos.js` | Nombres y frases de los estados |
| `js/presentacion.js`, `js/escena.js`, `js/escena_geometria.js` | Vista de presentación y su escena |
| `js/operacion.js`, `js/operacion_logica.js` | Vista de operación y sus decisiones |
| `css/`, `fuentes/`, `favicon.svg` | Estilos, fuentes locales y su licencia, icono |
| `herramientas/generar_escena.py` | Generador de la geometría de la escena |

Las pruebas del panel están en [pruebas.md](pruebas.md) y en [pruebas/panel_web/README.md](../pruebas/panel_web/README.md).

## 4. Abrirlo en la demo

1. Con el servidor corriendo, averigua la IP de la Pi (`hostname -I` en la propia Pi).
2. En el computador del proyector abre `http://<ip-pi>:8080/` y ponlo a pantalla completa.
3. En la laptop o el celular del operador abre `http://<ip-pi>:8080/operacion.html`.

El procedimiento completo, con comprobaciones y qué hacer si algo falla, está en [demo.md](demo.md).
