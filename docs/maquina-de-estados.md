# Máquina de estados

Ciclo de clasificación del ESP32. Fuente de verdad: [`banda_clasificadora.ino`](../firmware/banda_clasificadora/banda_clasificadora.ino) (función `cicloClasificacion`) y [`config.h`](../firmware/banda_clasificadora/config.h). Los nombres de los estados son los que viajan en la trama `ESTADO` ([protocolo-uart.md](protocolo-uart.md)) y los que muestra el panel ([panel-web.md](panel-web.md)).

## 1. Estados

| Estado | Banda | Qué ocurre |
| --- | --- | --- |
| `PAUSA` | Detenida | Estado al encender. Espera `RESTABLECER` (botón Arrancar del panel) o la tecla `r` del Monitor Serial |
| `ESPERA` | En marcha | Sin pieza en inspección |
| `LECTURA_NFC` | Detenida | El RC522 intenta leer la etiqueta, máximo 1.5 s |
| `CLASIFICANDO` | Detenida | La compuerta se mueve a su posición (0.4 s) |
| `LIBERA_INSPECCION` | En marcha | La pieza debe salir de la zona de inspección |
| `CONFIRMA_SALIDA` | En marcha | Se espera que la pieza pase por el sensor de salida |
| `RETORNO` | En marcha | La pieza ya pasó; la compuerta vuelve al centro 1 s después |
| `PAUSA_CONTENEDOR` | Detenida | El contenedor de destino está lleno; espera que se vacíe |
| `ERROR` | Detenida | Atasco o pieza que no llegó a la salida |
| `EMERGENCIA` | Detenida | Paro de emergencia |

## 2. Transiciones

```
 encender ──► PAUSA ──RESTABLECER──► ESPERA ──pieza en inspección──► LECTURA_NFC
                                       ▲                                 │ lee o vence 1.5 s
                                       │                                 ▼
                                    RETORNO ◄──pasó por salida── CONFIRMA_SALIDA   ┌─► PAUSA_CONTENEDOR
                                    (1 s)                              ▲           │   (lleno; sigue al vaciarse)
                                                                       │           │
                                                  CLASIFICANDO ──0.4 s─┴► LIBERA_INSPECCION
                                                       ▲
                                                       └── contenedor con espacio ◄┘

 Desde cualquier estado: PARO (panel) o tecla e ──► EMERGENCIA
 ATASCO o SIN_SALIDA ──► ERROR
 ERROR y EMERGENCIA ──RESTABLECER (sin pieza frente a un sensor)──► ESPERA
```

| De | A | Condición |
| --- | --- | --- |
| `PAUSA` | `ESPERA` | `RESTABLECER`. Envía `ALERTA,ARRANQUE,<origen>` y pone la banda en marcha |
| `ESPERA` | `LECTURA_NFC` | El sensor de inspección detecta la pieza. Detiene la banda |
| `LECTURA_NFC` | `CLASIFICANDO` | Hay UID o vencieron 1.5 s, y el contenedor destino tiene espacio |
| `LECTURA_NFC` | `PAUSA_CONTENEDOR` | El contenedor destino está lleno (`contenido >= capacidad`). Envía `ALERTA,CONTENEDOR_LLENO,<cat>` y suena el patrón doble |
| `PAUSA_CONTENEDOR` | `CLASIFICANDO` | El contenedor ya tiene espacio (llegó `VACIADO` o `CAPACIDAD`, o tecla `v`) |
| `CLASIFICANDO` | `LIBERA_INSPECCION` | Pasaron 0.4 s (`SERVO_MS`). Arranca la banda |
| `LIBERA_INSPECCION` | `CONFIRMA_SALIDA` | El sensor de inspección queda libre |
| `LIBERA_INSPECCION` | `ERROR` | La pieza sigue en inspección tras 5 s (`ALERTA,ATASCO,INSPECCION`) |
| `CONFIRMA_SALIDA` | `RETORNO` | La pieza pasó por el sensor de salida. Se cuenta, se guarda en memoria y se envía `PIEZA` |
| `CONFIRMA_SALIDA` | `ERROR` | La pieza se queda 5 s frente a la salida (`ALERTA,ATASCO,SALIDA`) o no llega en 6 s (`ALERTA,SIN_SALIDA`) |
| `RETORNO` | `ESPERA` | Pasó 1 s (`RETORNO_CENTRO_MS`). La compuerta vuelve al centro |
| cualquiera menos `EMERGENCIA` | `EMERGENCIA` | `PARO` o tecla `e`. Detiene el motor, lleva la compuerta al centro y la pieza en curso **no** se registra |
| `ERROR`, `EMERGENCIA` | `ESPERA` | `RESTABLECER` sin pieza frente a ningún sensor. Envía `ALERTA,RESTABLECIDO,<origen>` |

`RESTABLECER` solo actúa en `PAUSA`, `ERROR` y `EMERGENCIA`. En cualquier otro estado, o con una pieza frente a un sensor, el ESP32 responde `ALERTA,RESTABLECER_RECHAZADO,<motivo>` (`ESTADO` o `PIEZA_PRESENTE`) y no cambia de estado. En `PAUSA_CONTENEDOR` el restablecimiento no vacía el contenedor: vaciar es siempre una acción explícita (`VACIADO` desde el panel o tecla `v`).

## 3. Clasificación

| UID leído | Categoría | Motivo en `PIEZA` | Compuerta |
| --- | --- | --- | --- |
| Registrado como A | A | `OK` | Izquierda |
| Registrado como B | B | `OK` | Derecha |
| Registrado como R | R | `OK` | Centro |
| No está en la tabla | R | `NO_REGISTRADA` | Centro |
| Sin lectura en 1.5 s | R | `SIN_LECTURA` (UID `-`) | Centro |

Los contenedores cuentan las piezas desde el último vaciado. Con `RESTABLECER` el contador del contenedor no cambia.

## 4. Tiempos

Todos viven en [`config.h`](../firmware/banda_clasificadora/config.h). Los marcados `[PROVISIONAL]` no están medidos: se ajustan con el montaje real ([firmware/README.md](../firmware/README.md), sección de calibración).

| Constante | Valor | Para qué |
| --- | --- | --- |
| `LECTURA_NFC_MS` | 1500 ms | Máximo para leer la etiqueta |
| `NFC_SONDEO_LECTURA_MS` | 30 ms | Entre intentos de lectura dentro de `LECTURA_NFC` |
| `SERVO_MS` | 400 ms | Tiempo para que la compuerta llegue |
| `ATASCO_MS` | 5000 ms `[PROVISIONAL]` | Pieza que no sale de inspección, o que se queda frente a la salida |
| `SALIDA_TIMEOUT_MS` | 6000 ms `[PROVISIONAL]` | Máximo desde que se libera la inspección hasta que la pieza llega a la salida |
| `RETORNO_CENTRO_MS` | 1000 ms `[PROVISIONAL]` | Desde que la pieza pasa la salida hasta que la compuerta vuelve al centro |
| `PWM_BANDA_PCT` | 60 % `[PROVISIONAL]` | Velocidad de la banda |
| `CAPACIDAD_INICIAL` | 15 piezas | Capacidad de cada contenedor hasta que el panel la cambie (1 a 999) |
| `MEDICION_MS` | 50 ms | Ventana de cada medición de un HC-SR04 (se miden por turnos) |
| `UMBRAL_INSP_CM`, `UMBRAL_SALIDA_CM` | 5.0 cm | Distancia igual o menor: hay pieza |
| `MUESTRAS_ACTIVAR` y `MUESTRAS_LIBERAR` | 2 y 3 | Mediciones seguidas para pasar a presente y a libre |
| `MEDICIONES_DESCARTE` | 4 | Mediciones ignoradas al arrancar (GPIO14 emite un pulso al encender) |

## 5. Avisos durante el ciclo

Sin cambiar de estado, el ESP32 envía una alerta cuando:

- llega otra pieza a inspección mientras la anterior no ha terminado (`PIEZAS_JUNTAS`, en `CONFIRMA_SALIDA` y `RETORNO`; además suena un pitido corto);
- hay una pieza en la salida sin haber pasado por inspección, en `ESPERA` (`SALIDA_INESPERADA`; no se registra).

Cada alerta con su significado: [protocolo-uart.md](protocolo-uart.md).

## 6. Indicadores locales

| Estado | LED | Buzzer |
| --- | --- | --- |
| `PAUSA`, `PAUSA_CONTENEDOR` | Amarillo | Doble al entrar en `PAUSA_CONTENEDOR` |
| `ESPERA` a `RETORNO` | Verde | Corto en `PIEZAS_JUNTAS` |
| `ERROR`, `EMERGENCIA` | Rojo | Intermitente hasta restablecer |

Un `RESTABLECER` rechazado por pieza presente suena corto. Los pitidos duran `BUZZER_PULSO_MS` (120 ms) y el intermitente suena `BUZZER_ENCENDIDO_MS` (300 ms) cada `BUZZER_PERIODO_MS` (800 ms).

## 7. Memoria no volátil

El ESP32 guarda en NVS: el último `seq`, los conteos A/B/R y de piezas sin lectura, el contenido y la capacidad de cada contenedor, la tabla local y la cola de eventos sin ACK. Sobreviven a un reinicio o a un corte de energía. Tras reiniciar, el ESP32 siempre vuelve a `PAUSA`.
