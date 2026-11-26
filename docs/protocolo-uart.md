# Protocolo UART

Tramas de texto entre el ESP32 y la Raspberry Pi. Implementación en los dos lados: [`protocolo.cpp`](../firmware/banda_clasificadora/protocolo.cpp) (ESP32, con sus pruebas en [`test_logica.cpp`](../firmware/test/test_logica.cpp)) y [`protocolo.py`](../rpi/banda/protocolo.py) (Pi, con [`test_protocolo.py`](../rpi/tests/test_protocolo.py)). **Si cambias una trama, cambia ambos lados, sus pruebas y este documento en la misma tarea.**

## 1. Formato

```
<cuerpo>*HH\n
```

- Una trama por línea, ASCII, a 115200 baudios, 8N1 (UART2 del ESP32: TX GPIO17, RX GPIO16).
- `HH` es el XOR de todos los caracteres del cuerpo, en hexadecimal de dos dígitos (mayúsculas al enviar, se aceptan ambas al recibir).
- Una trama con checksum incorrecto o sin `*HH` se descarta y se cuenta como inválida (`stats.invalidas` en la Pi, `tramas invalidas` en el comando `s` del ESP32).
- Una línea de 700 caracteres o más (`MAX_LINEA`, incluye `*HH`) se descarta.
- El cuerpo son campos separados por coma. UID en hexadecimal mayúsculas sin `:`, de 1 a 20 caracteres; `-` significa "sin UID". Las categorías son `A`, `B` y `R` (rechazo).

Ejemplos reales (checksum calculado con `rpi/banda/protocolo.py`):

```
LATIDO,0,3,17*32
PIEZA,18,04A31FB26C8000,A,OK,2310,0*37
ESTADO,ESPERA*34
```

## 2. ESP32 a Raspberry Pi

| Trama | Cuándo se envía | Confirmación |
| --- | --- | --- |
| `PIEZA,<seq>,<uid>,<cat>,<motivo>,<ciclo_ms>,<reenvio>` | Cuando la pieza pasa por la salida (ver [maquina-de-estados.md](maquina-de-estados.md)) | `ACK,<seq>`; sin ella se reenvía |
| `LECTURA,<uid>,<cat>,<motivo>` | Al terminar la lectura NFC, siempre, también si falla | Ninguna: es informativa |
| `ESTADO,<nombre>` | En cada cambio de estado y al reconectar | Ninguna |
| `LATIDO,<pendientes>,<version_tabla>,<ultimo_seq>` | Cada 1 s (`LATIDO_MS`) | `VIVO,<version>` |
| `ALERTA,<codigo>[,<detalle>]` | Cuando ocurre el evento (sección 4) | Ninguna |
| `CONTENEDORES,<cA>,<cB>,<cR>,<capA>,<capB>,<capR>` | Al encender, al reconectar, tras cada pieza, vaciado o cambio de capacidad | Ninguna |

Campos:

- `seq`: número de secuencia de la pieza, creciente, guardado en NVS. `ciclo_ms`: milisegundos desde que se detectó la pieza hasta que pasó la salida.
- `motivo`: `OK`, `SIN_LECTURA` o `NO_REGISTRADA`. `SIN_LECTURA` va con `uid` `-` y `cat` `R`; `NO_REGISTRADA` va con `cat` `R`.
- `reenvio`: `0` en el primer envío y `1` si es un reintento o si la pieza esperó sin enlace.
- `pendientes`: eventos `PIEZA` sin `ACK` en la cola (hasta 16). `version_tabla`: versión de la tabla local del ESP32. `ultimo_seq`: último `seq` generado (0 si aún no hay piezas).
- `ESTADO`: uno de los nombres de la tabla de [maquina-de-estados.md](maquina-de-estados.md).

`LECTURA` no se guarda como pieza: el panel la usa para mostrar la pieza en curso y para el botón "Usar UID de la última lectura". La pieza actual se limpia cuando llega su `PIEZA` o el estado pasa a `ESPERA`, `PAUSA`, `ERROR` o `EMERGENCIA`.

## 3. Raspberry Pi a ESP32

| Trama | Efecto en el ESP32 |
| --- | --- |
| `ACK,<seq>` | Quita la pieza `seq` de la cola de pendientes |
| `VIVO,<version>` | Respuesta al latido; mantiene activo el enlace |
| `SYNC,<version>,<uid>=<cat>;<uid>=<cat>;...` | Reemplaza la tabla local (hasta 32 etiquetas) y la guarda en NVS. La lista puede ir vacía |
| `REENVIAR,<seq>` | Reenvía esa pieza si sigue pendiente; si no, responde `ALERTA,SEQ_NO_DISPONIBLE,<seq>` |
| `VACIADO,<A\|B\|R>` | Pone en 0 el contenido de ese contenedor |
| `CAPACIDAD,<A\|B\|R>,<n>` | Cambia la capacidad (`1 <= n <= 999`) y la guarda en NVS |
| `PARO` | Entra en `EMERGENCIA` si no estaba ya |
| `RESTABLECER` | Arranca desde `PAUSA` o sale de `ERROR`/`EMERGENCIA`; en otros casos responde `ALERTA,RESTABLECER_RECHAZADO,<motivo>` |

`SYNC` se valida entero antes de aplicarse: si algo está mal se conserva la tabla anterior y el ESP32 responde `ALERTA,SYNC_INVALIDO`; si es válido responde `ALERTA,SYNC_OK,<version>`. `VACIADO`, `CAPACIDAD`, `PARO` y `RESTABLECER` no llevan `ACK`: su confirmación es el `CONTENEDORES`, el `ESTADO` o la `ALERTA` que el ESP32 envía a continuación.

Cualquier otro texto, o un comando con campos inválidos, se descarta como "comando desconocido o mal formado" y cuenta como trama inválida.

Ejemplos:

```
ACK,18*6C
VIVO,3*19
SYNC,3,04A31FB26C8000=A;047B22C16C8000=B*7E
VACIADO,A*3A
CAPACIDAD,A,20*1B
PARO*0C
RESTABLECER*4E
```

## 4. Alertas

Las que envía el ESP32 con `ALERTA,<codigo>[,<detalle>]` (la Pi las traduce a un mensaje y un nivel para el panel):

| Código | Detalle | Significado | Nivel en el panel |
| --- | --- | --- | --- |
| `REINICIO` | Motivo: `ENCENDIDO`, `EXTERNO`, `SOFTWARE`, `PANICO`, `WATCHDOG`, `BROWNOUT`, `OTRO` | El ESP32 arrancó. `BROWNOUT` y `WATCHDOG` son críticos | advertencia (crítico en los dos casos citados) |
| `ARRANQUE` | `PANEL` o `MONITOR` | La banda se puso en marcha desde `PAUSA` | info |
| `RESTABLECIDO` | `PANEL` o `MONITOR` | Se salió de `ERROR` o `EMERGENCIA` | info |
| `RESTABLECER_RECHAZADO` | `PIEZA_PRESENTE` o `ESTADO` | No se pudo restablecer | advertencia |
| `EMERGENCIA` | `PANEL` o `MONITOR` | Paro de emergencia | crítico |
| `ATASCO` | `INSPECCION` o `SALIDA` | La pieza no salió de inspección o se quedó frente a la salida | crítico |
| `SIN_SALIDA` | | La pieza no llegó al sensor de salida a tiempo | crítico |
| `CONTENEDOR_LLENO` | Categoría | La banda se detiene hasta vaciar el contenedor | advertencia |
| `PIEZAS_JUNTAS` | | Llegó otra pieza antes de terminar la anterior | advertencia |
| `SALIDA_INESPERADA` | | Pasó una pieza por la salida sin detectarse en inspección; no se registra | advertencia |
| `NFC_FALLA` | | No se detecta el RC522; todas las piezas irán a rechazo | crítico |
| `SYNC_OK` | Versión de la tabla | La tabla local se actualizó | info |
| `SYNC_INVALIDO` | | El ESP32 rechazó la tabla enviada | advertencia |
| `PENDIENTES_PERDIDOS` | `seq` | Se llenó la cola de 16 eventos y se perdió ese `seq` | crítico |
| `SEQ_NO_DISPONIBLE` | `seq` | Pidieron reenviar un `seq` que ya no está pendiente | advertencia |

La Pi agrega sus propias alertas (no viajan por la UART): `ENLACE_OK`, `ENLACE_CAIDO`, `UART_HUECO`, `NUMERACION_REINICIADA` y `PARO_PANEL`.

## 5. Reglas de recuperación

**Entrega de piezas.** El ESP32 guarda cada `PIEZA` en una cola de 16 eventos (en NVS) y la reenvía cada 1 s (`REINTENTO_MS`) mientras haya enlace y no llegue su `ACK`. La Pi guarda cada pieza una sola vez (clave `época, seq`) y siempre responde `ACK`, incluso si es un duplicado, para que el ESP32 deje de reenviarla. La cola se guarda al agregar un evento, no al recibir su `ACK`: tras un reinicio puede reenviarse una pieza ya confirmada, y la Pi la descarta como duplicado y responde `ACK`.

**Huecos.** Si llega un `seq` mayor al esperado, la Pi pide `REENVIAR` de los que faltan (hasta 20 por hueco) y registra `UART_HUECO`. Con el historial vacío no pide huecos. Las piezas recuperadas se marcan como tardías.

**Enlace.** Cada lado da el enlace por caído si pasan 3 s sin una trama válida (`ENLACE_TIMEOUT_MS` en el ESP32, `ENLACE_TIMEOUT_S` en la Pi). Sin enlace el ESP32 sigue clasificando con su tabla local y conserva los eventos; la Pi, al recuperar el enlace, recibe los pendientes con `reenvio = 1`. Al reconectar, el ESP32 reenvía `ESTADO` y `CONTENEDORES`.

**Tabla de etiquetas.** La Pi es la tabla maestra. Cada `LATIDO` se responde con `VIVO,<version>`; si la versión que reporta el ESP32 no coincide con la de la base de datos, la Pi envía `SYNC` (como máximo una vez cada 2 s). Registrar o eliminar una etiqueta en el panel también dispara un `SYNC`.

**Pérdida de memoria del ESP32.** Si un `LATIDO` trae un `ultimo_seq` menor que el mayor ya registrado, el ESP32 perdió su memoria: la Pi abre una época nueva del historial (`NUMERACION_REINICIADA`) para no descartar sus piezas como duplicadas.

**Comandos de la Pi.** No se reintentan. Si el enlace está caído, el panel avisa que el comando puede no llegar ([panel-web.md](panel-web.md)).

## 6. Pruebas del protocolo

| Qué | Cómo |
| --- | --- |
| Checksum, armado e interpretación (ESP32) | [`firmware/test/correr_pruebas.sh`](../firmware/test/correr_pruebas.sh) |
| Checksum, interpretación y alertas (Pi) | `cd rpi && python3 -m unittest discover -s tests -t .` |
| Ambos lados contra un ESP32 emulado | [`rpi/emulador_esp32.py`](../rpi/emulador_esp32.py), ver [pruebas.md](pruebas.md) |
| Con hardware, sin sensores ni motor | [`pruebas/uart_test`](../pruebas/uart_test/esp32_uart_test/esp32_uart_test.ino) y [`pruebas/integracion_test`](../pruebas/integracion_test/README.md) |
