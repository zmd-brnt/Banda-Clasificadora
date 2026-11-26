// Prueba UART: ESP32 <-> Raspberry Pi, con las tramas reales del protocolo
//
// Conexiones:
//   ESP32 GPIO17 (TX2) ----> RPi GPIO15 (RXD / pin fisico 10)
//   ESP32 GPIO16 (RX2) <---- RPi GPIO14 (TXD / pin fisico 8)
//   ESP32 GND -------------- RPi GND   (pin fisico 6)
//
//   Ambos trabajan a 3.3V logico, no se necesita divisor de voltaje.
//
// Funcionamiento:
//   Usa el mismo formato de linea que el firmware final:  <cuerpo>*HH\n
//   donde HH es el XOR de los caracteres del cuerpo, en hexadecimal (docs/protocolo-uart.md).
//   El ESP32 envia "LATIDO,0,0,0*HH" cada 2 segundos por UART2 y espera "VIVO,<n>*HH" de la Raspberry Pi.
//   Las tramas con checksum incorrecto se descartan y se cuentan.
//   Todo se muestra por el Monitor Serial (USB) para depuracion.
//
// Criterio de exito:
//   - El Monitor Serial muestra "Enviado:  LATIDO,0,0,0*..." y "Recibido: VIVO,0 ... (checksum OK)".
//   - Si no llega respuesta en 1 segundo, muestra "Sin respuesta".

// Valores iguales que config.h (firmware/banda_clasificadora)
#define UART_BAUD 115200
#define PIN_UART_TX 17
#define PIN_UART_RX 16
#define MAX_LINEA 700

#define PERIODO_MS 2000
#define ESPERA_RESPUESTA_MS 1000

uint32_t latidos = 0;
uint32_t erroresChecksum = 0;
unsigned long tLatido = 0;
unsigned long tEnvio = 0;
bool esperando = false;

char linea[MAX_LINEA];
size_t largo = 0;

uint8_t checksum(const char* s) {
  uint8_t x = 0;
  while (*s) x ^= (uint8_t)*s++;
  return x;
}

void enviarTrama(const char* cuerpo) {
  char trama[MAX_LINEA + 4];
  snprintf(trama, sizeof(trama), "%s*%02X\n", cuerpo, checksum(cuerpo));
  Serial2.print(trama);
  Serial.print("Enviado:  ");
  Serial.print(trama);
}

// Valida "<cuerpo>*HH" y deja solo el cuerpo en la linea.
bool validarTrama(char* l) {
  char* asterisco = strrchr(l, '*');
  if (!asterisco || strlen(asterisco) != 3 || !isxdigit(asterisco[1]) || !isxdigit(asterisco[2])) return false;
  *asterisco = '\0';
  if (checksum(l) == (uint8_t)strtoul(asterisco + 1, nullptr, 16)) return true;
  *asterisco = '*';
  return false;
}

void procesarLinea(char* l) {
  if (!validarTrama(l)) {
    erroresChecksum++;
    Serial.printf("Recibido: %s  >> checksum INCORRECTO, descartada (%lu)\n", l, (unsigned long)erroresChecksum);
    return;
  }
  Serial.printf("Recibido: %s  (checksum OK)\n", l);
  if (strncmp(l, "VIVO,", 5) == 0) {
    if (esperando) {
      Serial.printf(">> OK - respuesta a LATIDO #%lu en %lu ms\n", (unsigned long)latidos,
                    (unsigned long)(millis() - tEnvio));
      esperando = false;
    }
  } else {
    Serial.println(">> Trama no esperada en esta prueba");
  }
  Serial.println("---");
}

void leerUart() {
  while (Serial2.available()) {
    char c = Serial2.read();
    if (c == '\r') continue;
    if (c == '\n') {
      linea[largo] = '\0';
      if (largo > 0) procesarLinea(linea);
      largo = 0;
    } else if (largo < MAX_LINEA - 1) {
      linea[largo++] = c;
    }
  }
}

void setup() {
  Serial.begin(115200);
  Serial2.begin(UART_BAUD, SERIAL_8N1, PIN_UART_RX, PIN_UART_TX);

  Serial.println("=== Prueba UART ESP32 ===");
  Serial.println("Enviando LATIDO cada 2 segundos por UART2 (formato <cuerpo>*HH)...");
  Serial.println("Esperando VIVO de la Raspberry Pi...");
  Serial.println();
  tLatido = millis() - PERIODO_MS;   // primer latido de inmediato
}

void loop() {
  leerUart();

  if (millis() - tLatido >= PERIODO_MS) {
    tLatido = millis();
    latidos++;
    enviarTrama("LATIDO,0,0,0");     // pendientes, version de la tabla, ultimo seq
    tEnvio = millis();
    esperando = true;
  }

  if (esperando && millis() - tEnvio >= ESPERA_RESPUESTA_MS) {
    Serial.println(">> Sin respuesta (timeout 1s)");
    Serial.println("---");
    esperando = false;
  }
}
