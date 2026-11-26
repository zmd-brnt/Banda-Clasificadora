# Hardware

Componentes, alimentación, pines y cableado del prototipo. Los pines salen de [`config.h`](../firmware/banda_clasificadora/config.h): si cambias uno allí, cámbialo aquí. `python3 pruebas/verificar_constantes.py` comprueba que los sketches de [pruebas/](../pruebas/README.md) usan los mismos valores que `config.h`.

> Los valores eléctricos de esta guía (consumos, tensiones del HC-SR04, divisor) son de hojas de datos típicas, no medidos. Compruébalos con tus módulos antes de conectar; el orden de montaje está en [pruebas.md](pruebas.md).

## 1. Componentes

| Función | Componente | Notas |
| --- | --- | --- |
| Controlador de tiempo real | ESP32 DevKit (30 pines) | Conecta por la etiqueta serigrafiada (GPIOxx), no por la posición del pin |
| Supervisor y panel | Raspberry Pi 3 Model B | Corre `rpi/servidor.py`; UART por el header de 40 pines |
| Lector NFC | RC522 (SPI) | Solo 3.3 V. Etiquetas NTAG213 (UID de 7 bytes) |
| Sensores de presencia | 2 × HC-SR04 | Inspección y salida; `Echo` de 5 V con divisor de voltaje |
| Compuerta | 2 × servo SG90 | Uno en cada lateral de la banda |
| Banda | Motor TT con driver TB6612FNG | Solo avanza (AIN1 y AIN2 fijos por cableado) |
| Indicadores | 3 LED (verde, amarillo, rojo) y buzzer activo | El buzzer va por un transistor NPN |
| Alimentación | Fuente de 5 V y 3 A para el ESP32 y los actuadores; fuente de 5 V y 2.5 A para la Pi | |

No hay pantalla, sensores infrarrojos ni botones físicos: el arranque, el restablecimiento y el paro de emergencia se piden desde el panel web ([panel-web.md](panel-web.md)) o con el Monitor Serial del ESP32.

## 2. Alimentación

```
             FUENTE 5 V · 3 A
             ┌───────────────┐
             │  +5V      GND │
             └───┬───────┬───┘
      ┌──────────┤       │
      │          │       └─────────────────────────────┐  (tierra común)
 RAMA LÓGICA   RAMA POTENCIA                            │
      │          ├── C 1000 µF / 16 V (junto a los servos)
      │          ├── Servo 1 y Servo 2 (+)              │
      │          └── TB6612 VM                          │
      ▼                                                 │
 ESP32 VIN ──► regulador ──► 3V3 ──┬── RC522 3.3V       │
 HC-SR04 VCC ×2 (+5 V lógica)      └── TB6612 VCC       │
 ESP32 GND ─────────────────────────────────────────────┘
 Raspberry Pi con su propia fuente; su GND se une al GND común por el cable de la UART
```

Reglas:

1. **Tierra común** para ESP32, fuente, TB6612, servos, sensores, RC522 y Raspberry Pi. Sin ella la UART y el PWM de los servos no funcionan.
2. Servos y motor **nunca** desde el pin 3V3 del ESP32: van a la rama de potencia de 5 V.
3. Las dos ramas salen de la bornera de la fuente, una no cuelga de la otra, para que el arranque de un servo no hunda la alimentación del ESP32.
4. Capacitor electrolítico de 1000 µF (mínimo 470 µF), 16 V o más, entre +5 V y GND de la rama de potencia, junto a los servos. Respeta la polaridad.
5. Capacitor cerámico de 100 nF entre las terminales del motor TT para reducir el ruido.
6. RC522 a 3.3 V (se daña con 5 V). Los HC-SR04 a 5 V de la rama lógica.
7. Con la Pi y el ESP32 solo se unen las tierras: no conectes sus pines de 5 V entre sí.
8. Mientras programas el ESP32 por USB, desconecta el +5 V que va a `VIN` y deja la GND común, salvo que hayas comprobado que tu placa tiene un diodo entre USB y `VIN`.

Consumo estimado en el peor caso: unos 2.7 A (servos con picos de ~650 mA cada uno y motor con arranque de ~1 A). Con una fuente de 3 A el margen es justo; una de 2 A no alcanza.

## 3. Pines del ESP32

| GPIO | Constante en `config.h` | Conecta a | Notas |
| --- | --- | --- | --- |
| 5 | `PIN_RC522_SS` | RC522 SDA (SS) | Pin de arranque: debe estar en ALTO al encender |
| 4 | `PIN_RC522_RST` | RC522 RST | |
| 18 | (VSPI por defecto) | RC522 SCK | |
| 23 | (VSPI por defecto) | RC522 MOSI | |
| 19 | (VSPI por defecto) | RC522 MISO | |
| 14 | `PIN_TRIG_INSP` | HC-SR04 inspección, Trig | Emite un pulso al encender; el firmware descarta las primeras mediciones |
| 34 | `PIN_ECHO_INSP` | HC-SR04 inspección, Echo, vía divisor | Solo entrada. Nunca 5 V directo |
| 27 | `PIN_TRIG_SALIDA` | HC-SR04 salida, Trig | |
| 35 | `PIN_ECHO_SALIDA` | HC-SR04 salida, Echo, vía divisor | Solo entrada. Nunca 5 V directo |
| 13 | `PIN_SERVO1` | Servo 1 (lateral izquierdo), señal | |
| 12 | `PIN_SERVO2` | Servo 2 (lateral derecho), señal | Pin de arranque: si estuviera en ALTO al encender, el ESP32 no arranca |
| 26 | `PIN_MOTOR_PWMA` | TB6612 PWMA | Velocidad de la banda |
| 25 | `PIN_STBY` | TB6612 STBY | ALTO habilita el driver. Va directo, sin botón |
| 32 | `PIN_LED_VERDE` | LED verde | |
| 33 | `PIN_LED_AMARILLO` | LED amarillo | |
| 2 | `PIN_LED_ROJO` | LED rojo | Es también el LED azul de la placa |
| 15 | `PIN_BUZZER` | Buzzer, vía transistor NPN | Pin de arranque: en BAJO solo silencia el log de arranque |
| 17 | `PIN_UART_TX` | Raspberry Pi RXD (pin 10) | UART2 a 115200 baudios |
| 16 | `PIN_UART_RX` | Raspberry Pi TXD (pin 8) | UART2 |

Libres: GPIO21, GPIO22, GPIO36 y GPIO39. No uses GPIO6 a GPIO11 (flash), GPIO1 y GPIO3 (USB serie) ni GPIO0 (BOOT).

## 4. Raspberry Pi

| Pin físico | Función | Conectar a |
| --- | --- | --- |
| 8 | GPIO14, TXD | ESP32 GPIO16 (RX2) |
| 10 | GPIO15, RXD | ESP32 GPIO17 (TX2) |
| 6 | GND | ESP32 GND |

TX va con RX (cruzado). Ambos lados trabajan a 3.3 V: no hace falta convertidor de nivel. La habilitación de la UART en la Pi está en [rpi/README.md](../rpi/README.md).

## 5. Cableado por módulo

### RC522

| RC522 | ESP32 |
| --- | --- |
| SDA | GPIO5 |
| SCK | GPIO18 |
| MOSI | GPIO23 |
| MISO | GPIO19 |
| RST | GPIO4 |
| IRQ | sin conectar |
| 3.3V y GND | 3V3 y GND |

Cables de menos de 15 cm. La etiqueta debe pasar a unos 2 cm o menos de la antena y siempre con la misma orientación. Evita metal detrás de la antena.

### HC-SR04 (dos)

| HC-SR04 | Inspección | Salida |
| --- | --- | --- |
| VCC | +5 V rama lógica | +5 V rama lógica |
| GND | GND común | GND común |
| Trig | GPIO14 | GPIO27 |
| Echo | GPIO34 vía divisor | GPIO35 vía divisor |

Divisor en cada `Echo` (1 kΩ en serie, 2 kΩ a GND; o dos de 1 kΩ en serie):

```
HC-SR04 Echo ──[1 kΩ]──┬────► GPIO34 (o GPIO35)
                       │
                     [2 kΩ]
                       │
                      GND
```

Con 1 kΩ y 2 kΩ un `Echo` de 5 V llega al pin con unos 3.3 V. **Mide ese nodo con multímetro antes de conectarlo al ESP32.** Si el `Echo` de tu módulo ya es de 3.3 V, el divisor no hace falta (compruébalo, no lo supongas). El firmware mide los dos sensores por turnos, no a la vez, para que uno no capte el eco del otro; oriéntalos de modo que no se apunten entre sí. El umbral de detección es de 5 cm ([`UMBRAL_INSP_CM` y `UMBRAL_SALIDA_CM`](../firmware/banda_clasificadora/config.h)).

### Compuerta: dos servos SG90

| Cable | Servo 1 (izquierdo) | Servo 2 (derecho) |
| --- | --- | --- |
| Café o negro (GND) | GND común | GND común |
| Rojo (V+) | +5 V rama de potencia | +5 V rama de potencia |
| Naranja o amarillo (señal) | GPIO13 | GPIO12 |

Los dos servos giran el mismo desplazamiento, a la vez y en el mismo sentido, así que los brazos quedan paralelos y no chocan. Centro: los dos brazos paralelos a la banda y la pieza pasa de frente (rechazo). Categoría A: giro a la izquierda. Categoría B: giro a la derecha.

```
  CENTRO (R)           IZQUIERDA (A)        DERECHA (B)
  |  S1      S2  |     |  S1      S2  |     |  S1      S2  |
  |  |        |  |     |   /       /  |     |  \       \   |
  |  |        |  |     |  /       /   |     |   \       \  |
  v  de frente         <- a la izquierda    a la derecha ->
```

Monta los dos servos con el eje hacia el mismo lado; si uno queda al revés se corrige con `SERVO_INVERTIR1` o `SERVO_INVERTIR2`. Los ángulos (`SERVO_CENTRO1/2` = 90°, `SERVO_DESVIO` = 45°) son `[PROVISIONAL]`: se calibran con [`pruebas/servo_test`](../pruebas/servo_test/servo_test.ino). Con el servo 2 conectado, presiona EN/RST: el ESP32 debe arrancar. Si no arranca, conecta la señal del servo 2 también a GPIO13, en paralelo con el servo 1 (se moverán igual pero ya no se calibran por separado). Si un servo tiembla o el ESP32 se reinicia al moverlos, revisa primero la fuente, el capacitor y la tierra común.

### Driver TB6612FNG y motor TT

| TB6612FNG | Conectar a |
| --- | --- |
| VM | +5 V rama de potencia |
| VCC | 3V3 del ESP32 |
| GND | GND común |
| PWMA | GPIO26 |
| AIN1 | 3.3 V, fijo |
| AIN2 | GND, fijo |
| STBY | GPIO25 |
| AO1, AO2 | Terminales del motor TT |
| PWMB, BIN1, BIN2, BO1, BO2 | Sin conectar |

Con AIN1 en ALTO y AIN2 en BAJO fijos, la banda solo avanza y el firmware solo controla `PWMA` (`PWM_BANDA_PCT` = 60 %, `[PROVISIONAL]`) y `STBY`. Si la banda avanza al revés, intercambia AO1 y AO2 en el motor: ya no se corrige en código. VM mínimo del TB6612: 4.5 V; si la fuente cae por debajo al moverse un servo, el driver se apaga.

### LEDs y buzzer

```
GPIO32 ──[330 Ω]──►|── GND      LED verde
GPIO33 ──[330 Ω]──►|── GND      LED amarillo
GPIO2  ──[330 Ω]──►|── GND      LED rojo

                 +5 V (rama lógica)
                   │
                [BUZZER activo]  (+ arriba, − abajo)
                   │
GPIO15 ──[1 kΩ]── B  NPN (2N2222 o BC547)
                   C ── terminal − del buzzer
                   E ── GND
```

Si el buzzer es magnético, agrega un diodo 1N4148 en paralelo (cátodo hacia +5 V). El orden de E, B y C cambia entre el 2N2222 y el BC547: revisa la hoja de datos. Qué indica cada color y cada patrón de pitidos: [maquina-de-estados.md](maquina-de-estados.md).

## 6. Paro de emergencia

No hay botón físico. El paro se pide desde el panel (comando `PARO`) o con la tecla `e` del Monitor Serial: el firmware pone el PWM del motor en 0 y lleva la compuerta al centro. **Limitación:** si el programa se traba, el motor no se corta por hardware; el watchdog reinicia el ESP32 en unos 5 s. Para detener la banda de inmediato, desconecta la alimentación de potencia.

## 7. Material

| Material | Cantidad |
| --- | --- |
| Resistencias de 330 Ω | 3 |
| Resistencias de 1 kΩ | 3 (buzzer y divisores) |
| Resistencias de 2 kΩ, o 2 de 1 kΩ en serie cada una | 2 |
| Transistor NPN 2N2222 o BC547 | 1 |
| Capacitor electrolítico de 470 a 1000 µF, 16 V o más | 1 |
| Capacitores cerámicos de 100 nF | 1 a 2 |
| Diodo 1N4148 (solo con buzzer magnético) | 1 |
| Bornera o regleta para la fuente | 1 |
