// Prueba de LEDs y buzzer activo (sin boton: el restablecimiento es desde el panel web)
//
// Conexiones (docs/conexiones.md §5.6 y §5.8):
//   GPIO32 -> 330 Ω -> LED verde -> GND
//   GPIO33 -> 330 Ω -> LED amarillo -> GND
//   GPIO2  -> 330 Ω -> LED rojo -> GND        (tambien enciende el LED azul de la placa)
//   GPIO15 -> 1 kΩ -> base del NPN; buzzer entre +5 V y colector; emisor a GND
//
// Que hace: secuencia automatica de LEDs y buzzer, con los mismos pitidos que el firmware.
//
// Comandos (Monitor Serial a 115200):
//   v / a / r -> encender/apagar LED verde / amarillo / rojo
//   b -> buzzer encendido 1 s con nivel fijo (ALTO)
//   q -> repetir la secuencia automatica
//
// Criterios de exito:
//   - Cada LED enciende solo con su comando y el color corresponde.
//   - Con 'b' el buzzer SUENA de forma continua durante 1 s. Si solo hace "clic" al encender y
//     apagar, es un buzzer PASIVO: avisar, porque el firmware asume buzzer ACTIVO.

// Valores iguales que config.h (firmware/banda_clasificadora)
#define LED_VERDE    32
#define LED_AMARILLO 33
#define LED_ROJO     2
#define BUZZER       15
#define BUZZER_PULSO_MS 120   // duracion de cada pitido (corto y doble)

void secuencia() {
  const uint8_t leds[] = {LED_VERDE, LED_AMARILLO, LED_ROJO};
  const char* nombres[] = {"verde", "amarillo", "rojo"};
  for (int i = 0; i < 3; i++) {
    Serial.printf("LED %s encendido\n", nombres[i]);
    digitalWrite(leds[i], HIGH);
    delay(700);
    digitalWrite(leds[i], LOW);
  }
  Serial.println("Buzzer: 3 pitidos cortos");
  for (int i = 0; i < 3; i++) {
    digitalWrite(BUZZER, HIGH);
    delay(BUZZER_PULSO_MS);
    digitalWrite(BUZZER, LOW);
    delay(BUZZER_PULSO_MS);
  }
  Serial.println("Usa v/a/r/b/q para probar cada elemento.");
}

void alternar(uint8_t pin, const char* nombre) {
  bool nuevo = !digitalRead(pin);
  digitalWrite(pin, nuevo);
  Serial.printf("LED %s %s\n", nombre, nuevo ? "encendido" : "apagado");
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_VERDE, OUTPUT);
  pinMode(LED_AMARILLO, OUTPUT);
  pinMode(LED_ROJO, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  digitalWrite(BUZZER, LOW);
  delay(300);
  Serial.println();
  Serial.println("=== Prueba LEDs y buzzer ===");
  secuencia();
}

void loop() {
  if (Serial.available()) {
    char c = Serial.read();
    if (c == 'v') alternar(LED_VERDE, "verde");
    else if (c == 'a') alternar(LED_AMARILLO, "amarillo");
    else if (c == 'r') alternar(LED_ROJO, "rojo");
    else if (c == 'q') secuencia();
    else if (c == 'b') {
      Serial.println("Buzzer con nivel fijo 1 s: debe sonar continuo (buzzer activo)");
      digitalWrite(BUZZER, HIGH);
      delay(1000);
      digitalWrite(BUZZER, LOW);
    }
  }
}
