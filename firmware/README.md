# Firmware del ESP32

Programa final del ESP32: detecta la pieza con los HC-SR04, detiene la banda, lee el UID con el RC522, clasifica con su tabla local, mueve la compuerta, confirma la salida, cuenta y reporta a la Raspberry Pi. Sigue clasificando aunque la Pi esté apagada.

> **Estado:** compila y las pruebas de la lógica pura pasan en la PC. **Todavía no se ha probado con el hardware montado.** Los valores `[PROVISIONAL]` de [`config.h`](banda_clasificadora/config.h) no están medidos (ver la sección de calibración).

Documentación relacionada: cableado y pines en [docs/hardware.md](../docs/hardware.md), ciclo en [docs/maquina-de-estados.md](../docs/maquina-de-estados.md), tramas en [docs/protocolo-uart.md](../docs/protocolo-uart.md) y pruebas en [docs/pruebas.md](../docs/pruebas.md).

## 1. Compilar y cargar

Biblioteca externa: **MFRC522** (miguelbalboa). Placa: *ESP32 Dev Module*. Mientras programas por USB, desconecta el +5 V que va a `VIN` y deja la GND común ([docs/hardware.md](../docs/hardware.md)).

Con `arduino-cli`, desde la raíz del repositorio:

```bash
arduino-cli lib install "MFRC522"
arduino-cli compile --fqbn esp32:esp32:esp32 firmware/banda_clasificadora
arduino-cli upload  --fqbn esp32:esp32:esp32 -p /dev/ttyUSB0 firmware/banda_clasificadora
arduino-cli monitor -p /dev/ttyUSB0 -c baudrate=115200
```

Con el Arduino IDE abre `banda_clasificadora/banda_clasificadora.ino` y carga. Con PlatformIO, desde `firmware/banda_clasificadora/`: `pio run -t upload` y `pio device monitor`.

## 2. Uso

Al encender, el ESP32 queda en `PAUSA` (LED amarillo, banda detenida). Pulsa **Arrancar** en el panel ([docs/panel-web.md](../docs/panel-web.md)) o `r` en el Monitor Serial. No hay botones físicos: el arranque, el restablecimiento y el paro de emergencia llegan por UART (`RESTABLECER`, `PARO`) o por el Monitor Serial.

Monitor Serial a 115200 baudios (escribe la letra y Enter):

| Tecla | Acción |
| --- | --- |
| `s` | Estado: ciclo, motor, compuerta, RC522, sensores con distancia, enlace, `seq`, pendientes, tabla, conteos y contenedores |
| `t` | Tabla local |
| `r` | Igual que **Arrancar** o **Restablecer** del panel |
| `e` | Paro de emergencia |
| `v` | Vacía el contenedor lleno (solo en `PAUSA_CONTENEDOR`) |
| `d` | Muestra u oculta las distancias de los HC-SR04 cada 500 ms |
| `l` | Muestra u oculta las tramas rutinarias (`LATIDO`, `ESTADO`, `VIVO`) |
| `a`, `b`, `n` | Registra la última etiqueta leída como A (izquierda), B (derecha) o rechazo |
| `x` | Borra la tabla local |
| `i`, `o`, `c` | Prueba manual de la compuerta: izquierda, derecha, centro |
| `h` o `?` | Ayuda |

Se guardan en memoria no volátil (NVS): el último `seq`, los conteos, el contenido y la capacidad de cada contenedor, la tabla local y la cola de eventos sin ACK ([docs/maquina-de-estados.md](../docs/maquina-de-estados.md)).

### Modo solo ESP32

Con `MODO_SOLO_ESP32` en 1 en `config.h` el firmware no transmite nada por UART y las etiquetas se registran con `a`, `b` y `n`; con la banda en `PAUSA` o `ESPERA`, acercar una etiqueta al RC522 muestra su UID y mueve la compuerta de prueba. El valor por defecto es 0 (sistema completo).

## 3. Estructura

| Archivo | Contenido | ¿Se prueba en la PC? |
| --- | --- | --- |
| `banda_clasificadora.ino` | Máquina de estados, comandos de la Pi, Monitor Serial y arranque | No |
| `config.h` | Pines, tiempos y umbrales | No |
| `protocolo.*` | Checksum, tramas y comandos | Sí |
| `tabla.*` | Tabla local UID a categoría | Sí |
| `pendientes.*` | Cola de eventos sin ACK | Sí |
| `deteccion.*` | Distancia y filtro de presencia | Sí |
| `ultrasonico.*` | Dos HC-SR04 medidos por turnos, con interrupciones | No |
| `actuadores.*` | Motor (PWMA) y compuerta doble (GPIO13 y GPIO12) | No |
| `interfaz.*` | Driver STBY, LEDs y buzzer activo | No |
| `nfc.*` | RC522 | No |
| `enlace.*` | UART: envío, recepción, latido y reintentos | No |

Las rutas son relativas a `firmware/banda_clasificadora/`.

## 4. Pruebas de la lógica pura (en la PC)

Desde la raíz del repositorio, con `g++` instalado:

```bash
bash firmware/test/correr_pruebas.sh
```

Resultado esperado: `TODAS LAS PRUEBAS PASARON`. El resto de las pruebas está en [docs/pruebas.md](../docs/pruebas.md).

## 5. Calibración

Con el montaje real, y anotando fecha, condición y resultado de cada medición:

1. **Umbrales HC-SR04:** [`pruebas/ultrasonico_test`](../pruebas/ultrasonico_test/ultrasonico_test.ino), modo `c`. Copia los umbrales sugeridos a `UMBRAL_INSP_CM` y `UMBRAL_SALIDA_CM`.
2. **Velocidad:** [`pruebas/motor_test`](../pruebas/motor_test/motor_test.ino). Elige el `PWM_BANDA_PCT` más bajo con el que la banda arranca con carga.
3. **Tiempos:** a esa velocidad mide (cronómetro o el `ciclo_ms` del panel) y ajusta `SALIDA_TIMEOUT_MS` (más o menos el doble del tiempo entre inspección y salida), `RETORNO_CENTRO_MS` (de la salida a la caída en el contenedor) y `ATASCO_MS`.
4. **Lectura NFC:** si la etiqueta queda antes o después del RC522 cuando la banda se detiene, mueve el sensor de inspección o la antena.
5. **Servos:** calibra con [`pruebas/servo_test`](../pruebas/servo_test/servo_test.ino) y copia `SERVO_CENTRO1/2`, `SERVO_DESVIO`, `SERVO_SENTIDO_IZQ` y `SERVO_INVERTIR1/2` a `config.h`.

Después de cambiar `config.h`, corre `python3 pruebas/verificar_constantes.py` para ver qué sketches de prueba quedaron con otro valor.

## 6. Limitaciones

- Los servos no informan su posición: la compuerta solo se verifica de forma indirecta con el sensor de salida y a simple vista.
- El paro es solo por software: si el programa se traba, el motor no se corta por hardware (el watchdog reinicia el ESP32 en unos 5 s).
- Si llegan piezas muy juntas, el ESP32 envía la alerta `PIEZAS_JUNTAS` y procesa la siguiente como una pieza nueva; con la banda a la velocidad de trabajo conviene medir la separación mínima que el sistema tolera.
- La cola de eventos guarda 16 piezas sin `ACK`; al llenarse se pierde la más antigua (`PENDIENTES_PERDIDOS`).
