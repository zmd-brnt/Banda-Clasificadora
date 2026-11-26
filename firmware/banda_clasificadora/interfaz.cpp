#include "interfaz.h"

#include "config.h"

// ---------------------------------------------------------------- Driver del motor

void DriverMotor::begin() {
  pinMode(PIN_STBY, OUTPUT);
  digitalWrite(PIN_STBY, HIGH);
}
