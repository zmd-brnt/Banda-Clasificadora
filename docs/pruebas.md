# Pruebas

Dos grupos: las pruebas por módulo en el hardware (sketches de [`pruebas/`](../pruebas/README.md)) y las pruebas automáticas que corren en la PC sin hardware. Un módulo no se integra hasta que el anterior cumpla su criterio de éxito. Si algo falla en el sistema completo, vuelve a la prueba del módulo para aislar la causa.

## 1. Orden de pruebas en el hardware

Cableado de cada módulo: [hardware.md](hardware.md). Todos los sketches usan el Monitor Serial a 115200 baudios y los mismos pines que [`config.h`](../firmware/banda_clasificadora/config.h) (`python3 pruebas/verificar_constantes.py` lo comprueba). Los sketches nuevos compilan pero **todavía no se han probado en el hardware montado**.

| # | Módulo | Prueba | Criterio de éxito |
| --- | --- | --- | --- |
| 0 | Fuente y tierras | Multímetro, sin módulos conectados | 4.9 a 5.2 V en ambas ramas; continuidad entre todas las GND; sin continuidad entre +5 V y GND |
| 1 | ESP32 solo | Ejemplo *Blink* del IDE | Carga sin errores y el LED parpadea |
| 2 | Compuerta (2 servos) | [`servo_test`](../pruebas/servo_test/servo_test.ino) | Centro, izquierda y derecha repetibles; los dos brazos giran a la vez sin tocarse; el ESP32 arranca con GPIO12 conectado y no se reinicia. Aquí se calibran `SERVO_CENTRO1/2`, `SERVO_DESVIO`, `SERVO_SENTIDO_IZQ` y `SERVO_INVERTIR1/2` |
| 3 | RC522 | [`nfc_test`](../pruebas/nfc_test/nfc_test.ino) | Versión del chip `0x91` o `0x92`; el mismo UID en cada lectura; UID de 7 bytes con las NTAG213 |
| 4 | HC-SR04 (2) | [`ultrasonico_test`](../pruebas/ultrasonico_test/ultrasonico_test.ino). **Antes de conectar `Echo`, mide el divisor con multímetro** | `Echo` llega al ESP32 a 3.3 V o menos; distancia estable con la banda libre; cambia claramente al pasar la pieza real; un sensor no capta al otro. Los modos `m`, `c`, `x` y `e` miden, calibran umbrales, prueban interferencia y recorren los estados del objeto |
| 5 | Motor y TB6612 | [`motor_test`](../pruebas/motor_test/motor_test.ino) | El motor gira hacia adelante y cambia de velocidad; si gira al revés se intercambian AO1 y AO2; el ESP32 no se reinicia. Sirve para elegir `PWM_BANDA_PCT` |
| 6 | LEDs y buzzer | [`indicadores_test`](../pruebas/indicadores_test/indicadores_test.ino) | Cada LED enciende con su comando; con `b` el buzzer suena continuo (si solo hace clic, es pasivo y el firmware asume activo) |
| 7 | UART con la Pi | [`uart_test`](../pruebas/uart_test/esp32_uart_test/esp32_uart_test.ino) y [`rpi_uart_test.py`](../pruebas/uart_test/rpi/rpi_uart_test.py) | Se intercambian `LATIDO` y `VIVO` con checksum correcto durante 5 minutos sin errores |
| 8 | RC522, servos y UART juntos | [`integracion_test`](../pruebas/integracion_test/README.md) | Los casos de su README |
| 9 | Todo junto | [`firmware/banda_clasificadora`](../firmware/README.md) | El ESP32 no se reinicia con servo y motor moviéndose a la vez y el RC522 sigue leyendo; el comando `s` del Monitor Serial muestra el estado. Si falla, mide el voltaje en `VIN` mientras arranca el motor |

Las pruebas del sistema completo (50 ciclos con piezas A, B y sin etiqueta, atasco, etiqueta ausente, corte de alimentación y desconexión de la Pi) usan el historial en CSV del panel como evidencia. La lista para la presentación está en [demo.md](demo.md).

## 2. Pruebas automáticas (sin hardware)

Todas desde la raíz del repositorio. Resultado esperado al escribir este documento:

| Qué prueba | Comando | Resultado |
| --- | --- | --- |
| Lógica pura del firmware (protocolo, tabla, cola de pendientes, filtro de presencia). Necesita `g++` | `bash firmware/test/correr_pruebas.sh` | `TODAS LAS PRUEBAS PASARON` (93 verificaciones) |
| Servidor de la Pi: protocolo, SQLite, supervisor con ESP32 emulado, HTTP | `cd rpi && python3 -m unittest discover -s tests -t .` | `OK` (61 pruebas) |
| Lógica del panel en JavaScript. Necesita Node.js en la PC | `node --test pruebas/panel_web/unit/*.mjs` | 35 pruebas `pass`, 0 `fail` |
| Panel de punta a punta con Chromium y el emulador | `bash pruebas/panel_web/correr.sh` | Cada caso `ok`; código de salida 0 |
| Sketches de `pruebas/` con las constantes de `config.h` | `python3 pruebas/verificar_constantes.py` | `Sin diferencias` |
| Compilar el firmware | `arduino-cli compile --fqbn esp32:esp32:esp32 firmware/banda_clasificadora` | Sin errores |

Las pruebas del panel de punta a punta (puerto 8091, Playwright) se describen en [pruebas/panel_web/README.md](../pruebas/panel_web/README.md). Node.js y Playwright son herramientas del computador de desarrollo: la Raspberry Pi no necesita ni compilar ni Node.

## 3. Emulador del ESP32

[`rpi/emulador_esp32.py`](../rpi/emulador_esp32.py) habla el mismo protocolo que el firmware sin hardware. Es una **herramienta de pruebas automáticas y de desarrollo**: no tiene sensores, motor ni NFC, y sus piezas y etiquetas son inventadas. No sustituye ninguna prueba con el hardware.

```bash
cd rpi
python3 emulador_esp32.py                  # imprime un puerto virtual /dev/pts/N
python3 servidor.py --puerto /dev/pts/N    # en otra terminal
```

Arranca en `PAUSA`, como el firmware: hay que pulsar **Arrancar** en el panel (o escribir `r`). Opciones: `--intervalo <s>` (segundos entre piezas, por defecto 4), `--perder <p>` (probabilidad de perder cada `PIEZA`, para probar reenvíos), `--puerto-fijo <ruta>` (enlace simbólico al puerto virtual). Teclas (escribir y Enter): `c` enlace caído 10 s, `e` emergencia, `r` restablecer, `n` pieza sin etiqueta, `u` etiqueta no registrada, `p` pausar o reanudar, `s` estado.

## 4. Qué cubre cada prueba

| Comportamiento | Dónde se comprueba |
| --- | --- |
| Tramas, checksum y comandos, incluidos `RESTABLECER` y `LECTURA` | `test_logica.cpp`, `test_protocolo.py` |
| ACK, duplicados, huecos, `SYNC`, épocas y enlace | `test_supervisor.py` |
| Pieza actual, `estado_desde` y `RESTABLECER` en el servidor | `test_supervisor_panel.py`, `test_servidor.py` |
| Modelo del panel, textos, conexión y reglas de la vista de operación | `pruebas/panel_web/unit/*.mjs` |
| Ciclo completo, recarga a mitad de ciclo, contenedor lleno, paro, caída del servidor | `pruebas/panel_web/e2e.mjs` |

Los archivos de la tabla están en [`firmware/test/`](../firmware/test/test_logica.cpp), [`rpi/tests/`](../rpi/tests/test_supervisor.py) y [`pruebas/panel_web/`](../pruebas/panel_web/README.md).
