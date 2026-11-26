// interfaz.h — Habilitacion del driver
//
// No hay boton fisico de paro: el paro de emergencia es por software (panel web / Monitor Serial).

#pragma once
#include <Arduino.h>

class DriverMotor {
 public:
  void begin();   // habilita el TB6612 (STBY = ALTO); el motor sigue parado porque PWM = 0
};
