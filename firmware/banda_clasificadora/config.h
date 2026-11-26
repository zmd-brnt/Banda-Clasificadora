// config.h — Pines, tiempos y umbrales del firmware de la banda clasificadora
//
// Pines: docs/conexiones.md §3 (con las decisiones HC-SR04 y AIN1/AIN2 fijos).
//
// IMPORTANTE: los valores marcados [PROVISIONAL] NO estan medidos. Son un punto de partida
// para que el firmware funcione en la mesa; se reemplazan con las mediciones del montaje
// real (velocidad de la banda, distancias, umbrales de los HC-SR04). Ver docs/mecanica.md
// cuando exista y la seccion "Calibracion" de firmware/README.md.

#pragma once

// ---------------------------------------------------------------- Pines
// RC522 (SPI VSPI)
#define PIN_RC522_SS     5
#define PIN_RC522_RST    4
// SCK 18, MOSI 23, MISO 19: bus VSPI por defecto (SPI.begin())

// HC-SR04 (Echo SIEMPRE a traves del divisor de voltaje, docs/conexiones.md §5.3)
#define PIN_TRIG_INSP    14
#define PIN_ECHO_INSP    34
#define PIN_TRIG_SALIDA  27
#define PIN_ECHO_SALIDA  35

// Compuerta doble: dos servos SG90, uno en cada lateral de la banda (docs/conexiones.md §5.4)
#define PIN_SERVO1       13     // lateral izquierdo
#define PIN_SERVO2       12     // lateral derecho (pin de arranque: no debe estar en ALTO al encender)

// TB6612FNG: AIN1 = 3.3 V y AIN2 = GND fijos por cableado (solo avanza)
#define PIN_MOTOR_PWMA   26

// STBY del TB6612: GPIO25 lo pone en ALTO (habilita el driver). Sin boton fisico de paro:
// el paro de emergencia es por software desde el panel web (comando PARO) o el Monitor Serial.
#define PIN_STBY         25

// GPIO36 libre: ya no hay boton fisico. Arrancar y restablecer se hacen desde el panel
// (comando RESTABLECER) o con 'r' en el Monitor Serial.

// LEDs y buzzer (buzzer ACTIVO, a traves de transistor NPN)
#define PIN_LED_VERDE    32
#define PIN_LED_AMARILLO 33
#define PIN_LED_ROJO     2
#define PIN_BUZZER       15

// UART2 hacia la Raspberry Pi
#define PIN_UART_TX      17
#define PIN_UART_RX      16
#define UART_BAUD        115200

// ---------------------------------------------------------------- Servo
// Mismos valores que pruebas/servo_test. Calibrar ahi y copiar aqui.
// Los dos servos giran SIEMPRE el mismo desplazamiento, a la vez y en el mismo sentido:
// los brazos quedan paralelos y no chocan. A -> izquierda, B -> derecha, otro -> centro (de frente).
#define SERVO_FREQ       50
#define SERVO_RESOL      16
#define SERVO_CANAL1     0      // solo para el core ESP32 2.x (canales 0 y 1: mismo temporizador, 50 Hz)
#define SERVO_CANAL2     1
#define SERVO_PULSO_MIN_US 500  // ~0°
#define SERVO_PULSO_MAX_US 2400 // ~180°
#define SERVO_CENTRO1    90     // [PROVISIONAL] brazo 1 paralelo a la banda
#define SERVO_CENTRO2    90     // [PROVISIONAL] brazo 2 paralelo a la banda
#define SERVO_DESVIO     45     // [PROVISIONAL] grados que giran para desviar
#define SERVO_SENTIDO_IZQ  1    // +1 o -1: sentido de giro que manda la pieza a la izquierda
#define SERVO_INVERTIR1  false  // true si el servo 1 esta montado al reves
#define SERVO_INVERTIR2  false  // true si el servo 2 esta montado al reves

// ---------------------------------------------------------------- Motor
#define MOTOR_FREQ       20000  // Hz (el TB6612 admite hasta 100 kHz)
#define MOTOR_RESOL      10     // bits
#define MOTOR_CANAL      2      // solo para el core ESP32 2.x (otro temporizador que el servo)
#define PWM_BANDA_PCT    60     // [PROVISIONAL] ciclo de trabajo de la banda en %

// ---------------------------------------------------------------- HC-SR04
#define MEDICION_MS        50     // ventana por medicion; los dos sensores se miden alternados
#define UMBRAL_INSP_CM     5.0f   // decision del equipo (23-nov): solo se detecta hasta 5 cm. Distancia <= umbral -> hay pieza en inspeccion
#define UMBRAL_SALIDA_CM   5.0f   // decision del equipo (23-nov): solo se detecta hasta 5 cm. Distancia <= umbral -> hay pieza en la salida
#define DISTANCIA_MIN_CM   1.0f   // ecos mas cortos se consideran invalidos
#define MUESTRAS_ACTIVAR   2      // mediciones "cercano" seguidas para pasar a presente
#define MUESTRAS_LIBERAR   3      // mediciones "libre/sin eco" seguidas para pasar a libre
#define MEDICIONES_DESCARTE 4     // al arrancar (GPIO14 emite un pulso al encender)

// ---------------------------------------------------------------- Tiempos del ciclo (ms)
#define LECTURA_NFC_MS      1500  // documento de avance §5
#define SERVO_MS            400   // tiempo para que la compuerta llegue (integracion_test)
#define ATASCO_MS           5000  // [PROVISIONAL] "N segundos" del avance §11
#define SALIDA_TIMEOUT_MS   6000  // [PROVISIONAL] maximo desde que se libera la inspeccion
                                  // hasta que la pieza llega al sensor de salida
#define RETORNO_CENTRO_MS   1000  // [PROVISIONAL] desde que la pieza pasa la salida hasta
                                  // regresar la compuerta al centro
#define CAPACIDAD_INICIAL   15    // piezas por contenedor; se cambia desde el panel

// ---------------------------------------------------------------- Enlace con la Raspberry Pi
// 1 = ESP32 solo (sin Raspberry Pi): no se transmite nada por UART, no se encolan eventos y las
//     etiquetas se registran con el teclado del Monitor Serial (a/b/n). 0 = sistema completo.
#define MODO_SOLO_ESP32    0
#define LATIDO_MS          1000
#define ENLACE_TIMEOUT_MS  3000
#define REINTENTO_MS       1000
#define MAX_LINEA          700

// ---------------------------------------------------------------- Intervalos del programa principal (ms)
#define NFC_SONDEO_LECTURA_MS  30    // entre intentos de leer la etiqueta en LECTURA_NFC
#define NFC_SONDEO_MS          150   // modo solo ESP32: entre sondeos del RC522 en reposo
#define GIRO_PRUEBA_MS         1500  // modo solo ESP32: la compuerta de prueba vuelve al centro
#define MISMA_ETIQUETA_MS      800   // modo solo ESP32: misma etiqueta frente al lector = una sola
#define DISTANCIAS_MS          500   // periodo de la tecla 'd' del Monitor Serial

// ---------------------------------------------------------------- Interfaz local (buzzer)
#define BUZZER_PULSO_MS        120   // duracion de cada pitido (corto y doble)
#define BUZZER_DOBLE_INICIO_MS 240   // inicio del segundo pitido del patron doble
#define BUZZER_DOBLE_FIN_MS    360   // fin del patron doble
#define BUZZER_PERIODO_MS      800   // periodo del patron intermitente
#define BUZZER_ENCENDIDO_MS    300   // tiempo sonando dentro de cada periodo intermitente
