#include "interfaz.h"

#include "config.h"

// ---------------------------------------------------------------- Driver del motor

void DriverMotor::begin() {
  pinMode(PIN_STBY, OUTPUT);
  digitalWrite(PIN_STBY, HIGH);
}

// ---------------------------------------------------------------- Boton Restablecer

void BotonRestablecer::begin() {
  pinMode(PIN_RESTABLECER, INPUT);   // GPIO36: solo entrada; pull-up externo de 10 kΩ
  estable_ = lectura_ = digitalRead(PIN_RESTABLECER);
  tCambio_ = millis();
}

bool BotonRestablecer::pulsado() {
  bool ahora = digitalRead(PIN_RESTABLECER);
  if (ahora != lectura_) {
    lectura_ = ahora;
    tCambio_ = millis();
  }
  if (lectura_ != estable_ && millis() - tCambio_ >= ANTIRREBOTE_MS) {
    estable_ = lectura_;
    return estable_ == LOW;   // flanco de bajada estable = pulsacion
  }
  return false;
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
      sonar = t < 120;
      if (t >= 120) patron_ = BUZZER_APAGADO;
      break;
    case BUZZER_DOBLE:
      sonar = t < 120 || (t >= 240 && t < 360);
      if (t >= 360) patron_ = BUZZER_APAGADO;
      break;
    case BUZZER_INTERMITENTE:
      sonar = (t % 800) < 300;
      break;
  }
  digitalWrite(PIN_BUZZER, sonar ? HIGH : LOW);
}
