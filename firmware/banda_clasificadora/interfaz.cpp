#include "interfaz.h"

#include "config.h"

// ---------------------------------------------------------------- Driver del motor

void DriverMotor::begin() {
  pinMode(PIN_STBY, OUTPUT);
  digitalWrite(PIN_STBY, HIGH);
}

// ---------------------------------------------------------------- LEDs y buzzer

void Avisos::begin() {
  pinMode(PIN_LED_VERDE, OUTPUT);
  pinMode(PIN_LED_AMARILLO, OUTPUT);
  pinMode(PIN_LED_ROJO, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  leds(false, false, false);
  digitalWrite(PIN_BUZZER, LOW);
}

void Avisos::leds(bool verde, bool amarillo, bool rojo) {
  digitalWrite(PIN_LED_VERDE, verde);
  digitalWrite(PIN_LED_AMARILLO, amarillo);
  digitalWrite(PIN_LED_ROJO, rojo);
}

void Avisos::buzzer(PatronBuzzer p) {
  if (p == patron_ && p == BUZZER_INTERMITENTE) return;   // ya estaba sonando
  patron_ = p;
  tInicio_ = millis();
}

// Buzzer ACTIVO: basta con encender/apagar el transistor.
void Avisos::actualizar() {
  unsigned long t = millis() - tInicio_;
  bool sonar = false;
  switch (patron_) {
    case BUZZER_APAGADO: break;
    case BUZZER_CORTO:
      sonar = t < BUZZER_PULSO_MS;
      if (t >= BUZZER_PULSO_MS) patron_ = BUZZER_APAGADO;
      break;
    case BUZZER_DOBLE:
      sonar = t < BUZZER_PULSO_MS || (t >= BUZZER_DOBLE_INICIO_MS && t < BUZZER_DOBLE_FIN_MS);
      if (t >= BUZZER_DOBLE_FIN_MS) patron_ = BUZZER_APAGADO;
      break;
    case BUZZER_INTERMITENTE:
      sonar = (t % BUZZER_PERIODO_MS) < BUZZER_ENCENDIDO_MS;
      break;
  }
  digitalWrite(PIN_BUZZER, sonar ? HIGH : LOW);
}
