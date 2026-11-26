#!/usr/bin/env python3
"""
Prueba UART: Raspberry Pi <-> ESP32, con las tramas reales del protocolo

Conexiones:
  RPi GPIO14 (TXD / pin fisico 8)  ----> ESP32 GPIO16 (RX2)
  RPi GPIO15 (RXD / pin fisico 10) <---- ESP32 GPIO17 (TX2)
  RPi GND    (pin fisico 6)        ----- ESP32 GND

Requisitos:
  1. Habilitar UART en la Raspberry Pi:
     sudo raspi-config -> Interface Options -> Serial Port
       - Login shell over serial: NO
       - Serial port hardware enabled: YES
     Reiniciar la Pi despues de este cambio.

  2. Instalar pyserial:
     pip3 install pyserial

Funcionamiento:
  Usa el formato de linea del firmware final: <cuerpo>*HH\\n (HH = XOR del cuerpo, en hexadecimal;
  docs/protocolo-uart.md). Escucha las tramas LATIDO del ESP32 por /dev/serial0 y responde con
  VIVO,<version> inmediatamente. Las tramas con checksum incorrecto se descartan y se cuentan.
  El checksum y el armado de tramas vienen de rpi/banda/protocolo.py (el mismo modulo del servidor).

Criterio de exito:
  - La terminal muestra "Recibido: LATIDO,0,0,0" -> "Enviado:  VIVO,0", etc.
  - El Monitor Serial del ESP32 muestra los VIVO correspondientes.
"""

import os
import sys

import serial

# banda.protocolo vive en rpi/: se agrega esa carpeta al path relativa a este archivo
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "rpi"))
from banda import protocolo  # noqa: E402

PUERTO = "/dev/serial0"
BAUD = 115200


def main():
    print("=== Prueba UART Raspberry Pi ===")
    print(f"Puerto: {PUERTO}  Baud: {BAUD}")
    print("Esperando tramas LATIDO del ESP32...")
    print()

    try:
        ser = serial.Serial(PUERTO, BAUD, timeout=5)
    except serial.SerialException as e:
        print(f"Error al abrir {PUERTO}: {e}")
        print()
        print("Verifica que:")
        print("  1. El UART esta habilitado (sudo raspi-config)")
        print("  2. No hay otro proceso usando el puerto")
        print("  3. Tu usuario tiene permisos (grupo 'dialout')")
        print("     sudo usermod -a -G dialout $USER")
        sys.exit(1)

    contador = 0
    invalidas = 0

    try:
        while True:
            linea = ser.readline().decode("ascii", errors="replace").strip()

            if not linea:
                continue

            contador += 1
            cuerpo = protocolo.validar(linea)
            if cuerpo is None:
                invalidas += 1
                print(f"[{contador}] Trama invalida descartada ({invalidas}): {linea!r}")
                print("---")
                continue

            print(f"[{contador}] Recibido: {cuerpo}  (checksum OK)")

            if cuerpo.split(",")[0] == "LATIDO":
                respuesta = protocolo.cmd_vivo(0)
                ser.write(protocolo.trama(respuesta))
                print(f"[{contador}] Enviado:  {respuesta}")
            else:
                print(f"[{contador}] Trama no esperada en esta prueba, ignorada")

            print("---")

    except KeyboardInterrupt:
        print(f"\nPrueba terminada por el usuario. Tramas invalidas: {invalidas}")
    finally:
        ser.close()


if __name__ == "__main__":
    main()
