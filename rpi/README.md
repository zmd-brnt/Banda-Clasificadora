# Raspberry Pi: supervisor, base de datos y panel

[`servidor.py`](servidor.py) lee la UART del ESP32, guarda piezas y alertas en SQLite, responde `ACK`, `VIVO` y `SYNC`, y sirve el panel web ([`web/`](../web/index.html)) con datos en vivo. Protocolo: [docs/protocolo-uart.md](../docs/protocolo-uart.md). Panel y API: [docs/panel-web.md](../docs/panel-web.md).

> **Estado:** probado en la PC con pruebas automáticas y con el ESP32 emulado. **Todavía no se ha ejecutado con el ESP32 real.**

## 1. Requisitos

- Python 3.9 o más reciente (Raspberry Pi OS ya lo trae). Solo biblioteca estándar, más pyserial para la UART: `sudo apt install python3-serial`.
- UART habilitada: `sudo raspi-config`, *Interface Options*, *Serial Port*; "login shell over serial" **No** y "serial port hardware enabled" **Sí**. Reinicia y comprueba `ls -l /dev/serial0`.
- Tu usuario en el grupo `dialout` (`groups`; si no: `sudo usermod -aG dialout $USER` y vuelve a entrar).
- No se necesita compilar nada ni instalar Node en la Pi.

Cableado ESP32 y Pi: [docs/hardware.md](../docs/hardware.md).

## 2. Ejecutar

Desde la carpeta `rpi/` del repositorio:

```bash
python3 servidor.py
```

Abre `http://<ip-pi>:8080/` desde cualquier equipo de la misma red.

| Opción | Por defecto | Uso |
| --- | --- | --- |
| `--puerto` | `/dev/serial0` | Puerto serie del ESP32 (`/dev/ttyUSB0` si va por USB) |
| `--baud` | 115200 | |
| `--sin-uart` | | Solo panel y base de datos, sin abrir el puerto (no necesita pyserial) |
| `--host` | `0.0.0.0` | Dirección donde escucha (`127.0.0.1` = solo la propia Pi) |
| `--http` | 8080 | Puerto del panel |
| `--db` | `rpi/banda.db` | Archivo SQLite |
| `--web` | `../web` | Carpeta del panel |
| `-v` | | Muestra también `LATIDO`, `VIVO` y las peticiones HTTP |

Si el puerto no existe o se desconecta, el servidor lo reintenta cada 2 s sin cerrarse.

### Arranque automático

[`banda.service`](banda.service) es una unidad de systemd. Antes de instalarla edita `User` (tu usuario), `WorkingDirectory` y `ExecStart` (carpeta `rpi/` del repositorio clonado en la Pi) y, si no usas `/dev/serial0`, `--puerto`:

```bash
sudo cp banda.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now banda
systemctl status banda
journalctl -u banda -f              # ver el registro
```

## 3. Sin el ESP32

[`emulador_esp32.py`](emulador_esp32.py) habla el protocolo del firmware para desarrollar y probar el servidor y el panel. No sustituye al hardware. Uso, opciones y teclas: [docs/pruebas.md](../docs/pruebas.md).

## 4. Seguridad

No hay usuarios ni contraseñas: cualquiera en la red puede usar el panel y enviar comandos. Úsalo solo en una red de confianza.

## 5. Base de datos

`banda.db` (SQLite, no se sube al repositorio). Tablas: `etiquetas` (tabla maestra), `piezas` (clave única `epoca, seq`; `tardio` marca las que llegaron después de una desconexión), `alertas`, `contenedores` y `config` (versión de la tabla y época). Para consultarla:

```bash
sqlite3 banda.db "SELECT * FROM piezas ORDER BY id DESC LIMIT 10;"
```

## 6. Estructura y pruebas

| Archivo | Contenido |
| --- | --- |
| `servidor.py` | Programa principal: argumentos, puerto serie e hilos |
| `banda/protocolo.py` | Checksum, tramas, validación de UID y mensajes de alerta |
| `banda/db.py` | SQLite |
| `banda/supervisor.py` | ACK, duplicados, huecos, `SYNC`, épocas, enlace y eventos para el panel |
| `banda/servidor.py` | HTTP y SSE |
| `emulador_esp32.py` | ESP32 emulado |
| `tests/` | Pruebas unitarias e integración (supervisor con emulador en memoria, HTTP real en un puerto local) |

```bash
cd rpi
python3 -m unittest discover -s tests -t .
```

No necesitan pyserial ni hardware.
