# Prueba de integración: NFC, compuerta doble y UART

Comprueba que el lector RC522, los dos servos SG90 de la compuerta y el enlace UART con la Raspberry Pi funcionan **juntos**, siguiendo el ciclo de clasificación ([docs/maquina-de-estados.md](../../docs/maquina-de-estados.md)). **No usa los HC-SR04, el motor ni la banda**: la pieza (una etiqueta NFC) se acerca y se retira a mano.

> **Estado:** compila (`arduino-cli`, core esp32) y el script de la Pi se probó contra un ESP32 simulado. **Todavía no se ha probado en el hardware.**

Esta prueba usa una versión reducida del firmware ([`esp32_integracion_test.ino`](esp32_integracion_test/esp32_integracion_test.ino)) y del lado Pi ([`rpi_integracion_test.py`](rpi/rpi_integracion_test.py)). El sistema completo, con el [protocolo completo](../../docs/protocolo-uart.md), es [`firmware/banda_clasificadora`](../../firmware/README.md) con [`rpi/servidor.py`](../../rpi/README.md). El script de la Pi importa `rpi/banda/protocolo.py`, así que debe ejecutarse desde el repositorio completo.

## Qué sustituye a lo que falta

| Elemento del sistema | En esta prueba |
| --- | --- |
| Sensor de inspección detecta la pieza | La etiqueta **entra al campo del lector**. Para una pieza **sin etiqueta**, el comando `p` |
| Motor: la banda se detiene y arranca | Solo mensajes `[Banda] Detenida` y `[Banda] En marcha` en el Monitor Serial |
| La banda saca la pieza de la inspección | **Retirar la etiqueta del lector** a mano |
| Sensor de salida confirma el paso | Tiempo fijo de tránsito de 2 s (`TRANSITO_MS`) después de retirar la pieza |
| Atasco | La etiqueta sigue en el lector más de 5 s (`ATASCO_MS`) después de clasificarla |
| Doble lectura | La etiqueta ya leída queda en *HALT* y no dispara otro ciclo hasta que sale del campo |
| Piezas muy juntas | Entra otra etiqueta antes de que la compuerta vuelva al centro: `ALERTA,PIEZAS_JUNTAS` |
| Paro y restablecer | `e` y `r` del Monitor Serial, o `PARO` y `RESTABLECER` por UART |

No hay `PAUSA` ni `PAUSA_CONTENEDOR` (no hay arranque manual ni contenedores): el ESP32 empieza en `ESPERA`. Tampoco se simulan `LECTURA`, `CONTENEDORES` ni las alertas `SIN_SALIDA`, `SALIDA_INESPERADA`, `SYNC_OK`, `SYNC_INVALIDO` y `CONTENEDOR_LLENO`.

## Requisitos previos

`servo_test`, `nfc_test` y `uart_test` deben haber pasado ([docs/pruebas.md](../../docs/pruebas.md)). Pines y cableado: [docs/hardware.md](../../docs/hardware.md). Biblioteca MFRC522.

**Montaje en la mesa:** fija el RC522 y presenta cada etiqueta a **2 cm o menos** de la antena, siempre en la misma orientación. Ten a la vista la compuerta para verificar a ojo hacia dónde apuntan los brazos. Copia en el `.ino` la calibración que obtuviste en `servo_test` (`CENTRO_S1/S2`, `DESVIO_GRADOS`, `SENTIDO_IZQ`, `INVERTIR_S1/S2`).

## Ciclo de una pieza

```
ESPERA ──(etiqueta entra al campo, o 'p')──► LECTURA_NFC      "banda detenida", hasta 1.5 s
   ▲                                              │  tabla local: A, B o R
   │                                              ▼
   │                                        CLASIFICANDO      2 servos: A izq., B der., R centro (0.4 s)
   │                                              │  "banda en marcha"
   │                                              ▼
   │                                        LIBERA_INSPECCION retirar la etiqueta (máx. 5 s, si no ATASCO)
   │                                              │  (sin etiqueta se salta este paso)
   │                                              ▼
   │                                        CONFIRMA_SALIDA   tránsito simulado 2 s: conteo y PIEZA por UART
   │                                              ▼
   └────────────────────────────────────── RETORNO           1 s después, compuerta al centro

Desde cualquier estado: 'e' o PARO ──► EMERGENCIA.   ATASCO ──► ERROR.   Ambos salen con 'r' o RESTABLECER (lector libre).
```

En la práctica: **acerca la etiqueta, espera a ver la compuerta moverse y retírala**. Unos 3 s después aparece el evento y la compuerta vuelve al centro.

## Cómo ejecutar

1. **Anota los UID.** Con `nfc_test`, lee tus etiquetas y escribe los UID **en mayúsculas y sin `:`** (por ejemplo, `04:a1:b2:...` se escribe `04A1B2...`) en `TABLA`, dentro de [`rpi_integracion_test.py`](rpi/rpi_integracion_test.py). Asigna al menos una a `"A"`, otra a `"B"` y deja una **sin registrar**.
2. **ESP32:** carga `esp32_integracion_test/` (Arduino IDE, o `pio run -t upload` desde esa carpeta) y abre el Monitor Serial a 115200.
3. **Raspberry Pi:** desde la raíz del repositorio clonado en la Pi (necesita pyserial):
   ```bash
   python3 pruebas/integracion_test/rpi/rpi_integracion_test.py --reiniciar
   ```
   Otras opciones: `--perder-ack N` no responde 1 de cada N `ACK` (prueba de reintentos).
4. En 1 o 2 s el ESP32 debe mostrar `Enlace con la Raspberry Pi ACTIVO` y `SYNC aplicado` con tu tabla.

Comandos del Monitor Serial:

| Tecla | Acción |
| --- | --- |
| `p` | Llega una pieza **sin etiqueta** (simula el sensor de inspección) |
| `e` | Paro de emergencia: compuerta al centro; la pieza en curso no se registra |
| `r` | Restablece tras `ATASCO` o `EMERGENCIA` (el lector debe estar libre) |
| `s` | Estado: ciclo, enlace, `seq`, pendientes, tabla, conteos y tramas inválidas |
| `t` | Tabla local |
| `l` | Muestra u oculta `LATIDO` y `ESTADO` |

## Protocolo usado

Mismo formato y checksum que el sistema completo ([docs/protocolo-uart.md](../../docs/protocolo-uart.md)), con este subconjunto:

| Sentido | Trama |
| --- | --- |
| ESP32 a Pi | `PIEZA`, `ESTADO`, `LATIDO,<pendientes>,<version_tabla>,<ultimo_seq>` y `ALERTA` (`REINICIO`, `ATASCO`, `PIEZAS_JUNTAS`, `EMERGENCIA`, `RESTABLECIDO`, `RESTABLECER_RECHAZADO`, `NFC_FALLA`, `PENDIENTES_PERDIDOS`) |
| Pi a ESP32 | `ACK`, `VIVO`, `SYNC`, `REENVIAR`, `PARO` y `RESTABLECER` |

El ESP32 guarda en NVS el último `seq`, el conteo y la tabla. Los eventos sin `ACK` se reenvían cada 1 s mientras haya enlace; caben hasta 16.

## Casos de prueba

Repite cada caso las veces indicadas y anota el resultado. Guarda la captura del Monitor Serial, la salida de la Pi y `pruebas/integracion_test/rpi/historial_prueba.csv` como evidencia.

| # | Caso | Qué hacer | Resultado esperado | Rep. |
| --- | --- | --- | --- | --- |
| 1 | Categoría A | Acercar la etiqueta A y retirarla cuando se mueva la compuerta | Brazos a la **izquierda**; unos 2 s después de retirarla llega `PIEZA ... A OK` con `ACK`; la compuerta vuelve al centro 1 s después | 10 |
| 2 | Categoría B | Igual con la etiqueta B | Brazos a la **derecha**; `B OK` | 10 |
| 3 | No registrada | Etiqueta que no está en `TABLA` | Brazos al centro; `R NO_REGISTRADA` | 5 |
| 4 | Sin etiqueta | Enviar `p` sin etiqueta en el lector | Tras 1.5 s: `R SIN_LECTURA`, UID `-` | 5 |
| 5 | Doble lectura | Dejar la etiqueta A quieta 3 s en el lector y luego retirarla | **Un solo** evento | 3 |
| 6 | Atasco | Dejar la etiqueta más de 5 s en el lector | `ATASCO`, compuerta al centro y alerta en la Pi; `r` con la etiqueta puesta es rechazado (`RESTABLECER_RECHAZADO`); al retirarla, `r` vuelve a `ESPERA` y llega `RESTABLECIDO` | 2 |
| 7 | Piezas juntas | Clasificar A y, durante los 3 s de tránsito y retorno, acercar la B | `ALERTA PIEZAS_JUNTAS`; A se registra normal y después B se procesa como pieza nueva | 2 |
| 8 | Emergencia | Acercar una etiqueta y enviar `e` antes de retirarla | Compuerta al centro, `ALERTA EMERGENCIA`, **no** se registra evento; `r` (lector libre) vuelve a `ESPERA` | 2 |
| 9 | ACK perdido | Correr la Pi con `--perder-ack 3` y pasar 6 piezas | Aparecen `[REINTENTO]`; la Pi marca `Duplicado` y el CSV tiene cada `seq` **una sola vez** | 1 |
| 10 | Pi desconectada | Detener el script (Ctrl+C), pasar 3 piezas y volver a correrlo **sin** `--reiniciar` | El ESP32 clasifica igual con su tabla local y acumula 3 pendientes; al volver la Pi llegan con `ACK` y no faltan `seq` en el CSV | 1 |
| 11 | Reinicio del ESP32 | Pulsar EN con la Pi detenida y pasar una pieza A | `Tabla recuperada de memoria`; el conteo y el `seq` continúan (no vuelven a 0 ni 1); sigue clasificando A | 1 |
| 12 | Tabla nueva | Cambiar una categoría en `TABLA` y reiniciar el script | `SYNC aplicado` con la nueva versión; la pieza va a su nueva categoría | 1 |
| 13 | Estabilidad | 20 piezas seguidas mezclando A, B, no registradas y `p` | El ESP32 no se reinicia (no aparece `ALERTA REINICIO` en la Pi), 0 tramas inválidas (`s`) y el conteo A/B/R coincide en ambos lados | 1 |

**La prueba se aprueba** cuando los casos 1 a 4 clasifican correctamente en el 100 % de las repeticiones y los casos 5 a 13 cumplen el resultado esperado. Si el caso 13 falla porque el ESP32 se reinicia al mover los servos, el problema es la alimentación (capacitor y rama de potencia, [docs/hardware.md](../../docs/hardware.md)), no el código.

## Limitaciones

- **No hay sensor de salida:** la confirmación es un tiempo fijo. Esta prueba no detecta una pieza atorada entre la compuerta y el contenedor; eso se valida con los HC-SR04 en el sistema completo.
- **El lector hace de sensor de inspección:** una pieza sin etiqueta no se detecta sola, por eso existe `p`. En el sistema real el HC-SR04 de inspección dispara la lectura y el RC522 solo identifica.
- **Sin motor:** `TRANSITO_MS` y el `ciclo_ms` reportado incluyen el tiempo de tu mano; no son tiempos reales de la banda.
- **Los servos no informan su posición:** que la compuerta llegue al ángulo correcto se verifica a simple vista.
- **El paro es por software**, igual que en el sistema final: no hay botón físico.
- **Si se borra la NVS del ESP32** (por ejemplo con *Erase flash*), el `seq` vuelve a 1 y la Pi lo tomaría como duplicado: corre el script con `--reiniciar`.
- `PCD_SetAntennaGain(RxGain_max)` sube la ganancia del RC522 respecto a `nfc_test` para mejorar la lectura a unos 2 cm.
