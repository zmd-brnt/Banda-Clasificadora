#!/usr/bin/env python3
"""Compara las constantes de los sketches de pruebas/ con firmware/banda_clasificadora/config.h.

Lee los #define y los const de config.h y de cada sketch, empareja las constantes por nombre
(o por el alias de ALIAS, porque los sketches de prueba usan nombres mas cortos) e imprime las
diferencias. Sale con codigo 1 si hay alguna y con 0 si todo coincide.

Uso:  python3 pruebas/verificar_constantes.py
"""

import os
import re
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG = os.path.join(RAIZ, "firmware", "banda_clasificadora", "config.h")

SKETCHES = [
    "pruebas/integracion_test/esp32_integracion_test/esp32_integracion_test.ino",
    "pruebas/ultrasonico_test/ultrasonico_test.ino",
    "pruebas/servo_test/servo_test.ino",
    "pruebas/motor_test/motor_test.ino",
    "pruebas/indicadores_test/indicadores_test.ino",
    "pruebas/nfc_test/nfc_test.ino",
    "pruebas/uart_test/esp32_uart_test/esp32_uart_test.ino",
]

# nombre en el sketch -> nombre en config.h (los que se llaman igual no hacen falta)
ALIAS = {
    "SS_PIN": "PIN_RC522_SS", "RST_PIN": "PIN_RC522_RST",
    "TRIG_INSP": "PIN_TRIG_INSP", "ECHO_INSP": "PIN_ECHO_INSP",
    "TRIG_SALIDA": "PIN_TRIG_SALIDA", "ECHO_SALIDA": "PIN_ECHO_SALIDA",
    "SERVO1_PIN": "PIN_SERVO1", "SERVO2_PIN": "PIN_SERVO2",
    "UART2_TX": "PIN_UART_TX", "UART2_RX": "PIN_UART_RX", "BAUD_RATE": "UART_BAUD",
    "PIN_PWMA": "PIN_MOTOR_PWMA",
    "LED_VERDE": "PIN_LED_VERDE", "LED_AMARILLO": "PIN_LED_AMARILLO", "LED_ROJO": "PIN_LED_ROJO",
    "BUZZER": "PIN_BUZZER",
    "PWM_FREQ": "SERVO_FREQ", "PWM_RESOL": "SERVO_RESOL",
    "PWM_CHANNEL1": "SERVO_CANAL1", "PWM_CHANNEL2": "SERVO_CANAL2",
    "CANAL_S1": "SERVO_CANAL1", "CANAL_S2": "SERVO_CANAL2",
    "PULSO_MIN_US": "SERVO_PULSO_MIN_US", "PULSO_MAX_US": "SERVO_PULSO_MAX_US",
    "CENTRO_S1": "SERVO_CENTRO1", "CENTRO_S2": "SERVO_CENTRO2",
    "DESVIO_GRADOS": "SERVO_DESVIO", "SENTIDO_IZQ": "SERVO_SENTIDO_IZQ",
    "INVERTIR_S1": "SERVO_INVERTIR1", "INVERTIR_S2": "SERVO_INVERTIR2",
}
# Alias que solo valen en un sketch (en otro, el mismo nombre no tiene relacion con config.h)
ALIAS_POR_SKETCH = {
    "motor_test.ino": {"FREQ": "MOTOR_FREQ", "RESOL": "MOTOR_RESOL", "CANAL": "MOTOR_CANAL"},
}

_RE_DEFINE = re.compile(r"^\s*#define\s+([A-Za-z_]\w*)\s+(.+?)\s*$")
_RE_CONST = re.compile(r"^\s*(?:static\s+)?const(?:expr)?\s+[\w:]+\s+([A-Za-z_]\w*)\s*=\s*([^;]+);")


def _valor(texto):
    """Convierte el valor de una constante a numero/bool; devuelve None si no es un literal."""
    t = texto.strip()
    if t in ("true", "false"):
        return t == "true"
    t = re.sub(r"(?<=\d)[uUlLfF]+\b", "", t)
    if re.fullmatch(r"[+-]?\d+", t):
        return int(t)
    if re.fullmatch(r"[+-]?\d*\.\d+|[+-]?\d+\.\d*", t):
        return float(t)
    return None


def leer_constantes(ruta):
    """Devuelve {nombre: (valor, linea)} con la primera definicion de cada nombre."""
    consts = {}
    with open(ruta, encoding="utf-8") as f:
        for n, linea in enumerate(f, 1):
            linea = re.sub(r"//.*", "", linea)
            m = _RE_DEFINE.match(linea) or _RE_CONST.match(linea)
            if not m:
                continue
            v = _valor(m.group(2))
            if v is not None and m.group(1) not in consts:
                consts[m.group(1)] = (v, n)
    return consts


def main():
    oficial = leer_constantes(CONFIG)
    diferencias = 0
    comparadas = 0
    for rel in SKETCHES:
        base = os.path.basename(rel)
        alias = {**ALIAS, **ALIAS_POR_SKETCH.get(base, {})}
        for nombre, (valor, linea) in leer_constantes(os.path.join(RAIZ, rel)).items():
            destino = alias.get(nombre, nombre)
            if destino not in oficial:
                continue
            comparadas += 1
            esperado = oficial[destino][0]
            if valor != esperado:
                diferencias += 1
                print(f"{rel}:{linea}: {nombre} = {valor!r}, config.h {destino} = {esperado!r}")
    if diferencias:
        print(f"\n{diferencias} diferencia(s) en {comparadas} constantes comparadas.")
        return 1
    print(f"Sin diferencias ({comparadas} constantes comparadas con config.h).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
