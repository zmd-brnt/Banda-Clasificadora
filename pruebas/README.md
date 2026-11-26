# Pruebas

Sketches de prueba por módulo para el ESP32, la prueba de integración y las pruebas del panel. El orden, los criterios de éxito y las pruebas automáticas están en [docs/pruebas.md](../docs/pruebas.md); el cableado, en [docs/hardware.md](../docs/hardware.md).

> Los sketches compilan (`arduino-cli`, core esp32) pero **todavía no se han probado en el hardware montado**. Usan los mismos pines y constantes que [`config.h`](../firmware/banda_clasificadora/config.h): `python3 pruebas/verificar_constantes.py` lo comprueba.

## Contenido

| Carpeta | Qué prueba | Notas |
| --- | --- | --- |
| [`servo_test/`](servo_test/servo_test.ino) | Compuerta doble (2 servos, GPIO13 y GPIO12) | Calibra los ángulos. Comando `a`: ciclo automático |
| [`nfc_test/`](nfc_test/nfc_test.ino) | Lector RC522 | Muestra el UID de cada etiqueta |
| [`ultrasonico_test/`](ultrasonico_test/ultrasonico_test.ino) | Los dos HC-SR04 | Mide el divisor de `Echo` antes de conectarlo. Modos `m`, `c`, `x`, `e` |
| [`motor_test/`](motor_test/motor_test.ino) | TB6612 y motor | Arranca detenido (0 %); `b` aplica el ciclo de trabajo del firmware. Elige `PWM_BANDA_PCT` |
| [`indicadores_test/`](indicadores_test/indicadores_test.ino) | LEDs y buzzer activo | Sin botones |
| [`uart_test/`](uart_test/esp32_uart_test/esp32_uart_test.ino) | UART con la Pi | Tramas reales `LATIDO` y `VIVO`; lado Pi en [`rpi_uart_test.py`](uart_test/rpi/rpi_uart_test.py) |
| [`integracion_test/`](integracion_test/README.md) | RC522, servos y UART juntos | Sin sensores ni motor |
| [`panel_web/`](panel_web/README.md) | Panel de punta a punta con Playwright y el emulador | Corre en la PC |

## Requisitos de los sketches

- Arduino IDE o `arduino-cli` con el soporte de ESP32 (paquete *esp32 by Espressif Systems*). Placa *ESP32 Dev Module*.
- Monitor Serial a 115200 baudios.
- Biblioteca MFRC522 para `nfc_test` y `integracion_test`.
- Los scripts de la Pi ([`rpi_uart_test.py`](uart_test/rpi/rpi_uart_test.py) y [`rpi_integracion_test.py`](integracion_test/rpi/rpi_integracion_test.py)) necesitan pyserial y usan el módulo `rpi/banda/protocolo.py`, así que se ejecutan con la carpeta `rpi/` del repositorio completa.

## Pruebas automáticas

Desde la raíz del repositorio:

| Qué | Comando |
| --- | --- |
| Lógica del firmware | `bash firmware/test/correr_pruebas.sh` |
| Servidor de la Pi | `cd rpi && python3 -m unittest discover -s tests -t .` |
| Lógica del panel (JavaScript) | `node --test pruebas/panel_web/unit/*.mjs` |
| Panel de punta a punta | `bash pruebas/panel_web/correr.sh` |
| Constantes de los sketches | `python3 pruebas/verificar_constantes.py` |
