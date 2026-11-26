// interfaz.h — Habilitacion del driver, LEDs y buzzer
//
// No hay boton fisico de paro: el paro de emergencia es por software (panel web / Monitor Serial).

#pragma once
#include <Arduino.h>

class DriverMotor {
 public:
  void begin();   // habilita el TB6612 (STBY = ALTO); el motor sigue parado porque PWM = 0
};

enum PatronBuzzer { BUZZER_APAGADO, BUZZER_CORTO, BUZZER_DOBLE, BUZZER_INTERMITENTE };

class Avisos {
 public:
  void begin();
  void leds(bool verde, bool amarillo, bool rojo);
  void buzzer(PatronBuzzer p);   // CORTO y DOBLE suenan una vez; INTERMITENTE hasta apagarlo
  void actualizar();             // llamar en cada vuelta de loop()

 private:
  PatronBuzzer patron_ = BUZZER_APAGADO;
  unsigned long tInicio_ = 0;
};
