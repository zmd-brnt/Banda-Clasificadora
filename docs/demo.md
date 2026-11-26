# Lista de verificación de la demo

Para el día de la presentación, con el sistema montado y el hardware real. Marca cada paso. Si algo no coincide, ve a la sección 6. Contexto: [panel-web.md](panel-web.md), [maquina-de-estados.md](maquina-de-estados.md) y [hardware.md](hardware.md).

## 1. Antes de llegar

- [ ] Fuentes de 5 V, cable USB del ESP32 y cable de red o Wi-Fi de la Pi a mano. Piezas de prueba con etiqueta NFC: al menos una para el contenedor A, una para el B y una sin registrar.
- [ ] El firmware cargado es el de `firmware/banda_clasificadora` de la rama final y los valores `[PROVISIONAL]` de [`config.h`](../firmware/banda_clasificadora/config.h) ya se midieron en el montaje real (velocidad, umbrales, tiempos). Si no se midieron, avísalo antes de la demo.
- [ ] Laptop del operador y equipo del proyector en la **misma red** que la Pi. Anota su IP (`hostname -I` en la Pi): en esta lista se escribe `<ip-pi>`.
- [ ] Contenedores vacíos y colocados a la salida de cada lado de la compuerta.

## 2. Encender en orden

- [ ] 1. Revisa el cableado de [hardware.md](hardware.md): tierra común, divisores de `Echo`, capacitor junto a los servos.
- [ ] 2. Enciende la **Raspberry Pi** y espera a que arranque (cerca de un minuto). El servicio `banda` inicia solo; compruébalo con `systemctl status banda` (debe decir `active (running)`).
- [ ] 3. Enciende la fuente de 5 V del **ESP32 y los actuadores**. El ESP32 arranca en `PAUSA`: LED amarillo y banda detenida.

El orden recomendado hace que la Pi esté lista para sincronizar la tabla en cuanto el ESP32 conecte, pero no es obligatorio: el enlace se recupera solo en cualquier orden.

## 3. Comprobar el enlace

- [ ] En `http://<ip-pi>:8080/operacion.html` la barra superior dice **Enlace con ESP32: activo** y el estado es **Pausa**.
- [ ] No aparece el aviso **Sin conexión con la banda** en la presentación.
- [ ] Las alertas muestran `El ESP32 arrancó (ENCENDIDO)` y `Se recibe al ESP32 por UART`.

## 4. Abrir el panel

- [ ] En el computador del proyector: `http://<ip-pi>:8080/`, a pantalla completa. Debe verse el estado, la escena y los tres contenedores.
- [ ] En la laptop o el celular del operador: `http://<ip-pi>:8080/operacion.html`.

## 5. Probar antes de empezar

- [ ] **Registrar etiquetas.** Con el botón **Arrancar** la banda se pone en marcha. Pasa cada pieza por el lector: la primera vez irá a Rechazo (sin registro). En operación pulsa **Usar UID de la última lectura**, escribe el nombre, elige el contenedor y pulsa **Registrar etiqueta**. La tabla se envía sola al ESP32 y aparece la alerta `Tabla local del ESP32 actualizada`. Repite para cada pieza del contenedor A y del B.
- [ ] **Una pieza por contenedor.** Pasa una pieza A: la compuerta gira a la izquierda y la pieza cae en el contenedor A; el contador del contenedor sube y la presentación muestra su nombre. Repite con una B (derecha) y con una sin registrar (de frente, Rechazo). Cada pieza debe aparecer en el historial.
- [ ] **Paro de emergencia.** Con la banda en marcha pulsa **Paro de emergencia** y confirma: la banda se detiene, la compuerta va al centro, el LED rojo se enciende y suena el buzzer. Pulsa **Restablecer** (sin ninguna pieza frente a los sensores) y la banda vuelve a `Esperando pieza`.
- [ ] **Contenedor lleno.** Si hay tiempo, baja la capacidad de un contenedor (**Cambiar capacidad**) hasta que se llene: la banda se detiene con el aviso de contenedor lleno; **Vaciar <categoría>** la libera.
- [ ] Deja todo en `Esperando pieza` o `Pausa`, con los contenedores vaciados, y vuelve a revisar el enlace.

## 6. Si algo falla

| Síntoma | Qué revisar |
| --- | --- |
| La página no abre | `ping <ip-pi>` desde el equipo; que ambos estén en la misma red; en la Pi `systemctl status banda`. Si el servicio cayó: `sudo systemctl restart banda` y `journalctl -u banda -f` para ver el motivo |
| Abre pero dice **Sin conexión con la banda** | Mira el enlace en operación. Si dice **caído**: UART mal cableada (TX con RX, GND común), ESP32 sin energía o puerto serie mal elegido (`--puerto`). Si dice **activo** y el aviso sigue, recarga la página; la vista pide de nuevo los datos al reconectar |
| El enlace no vuelve | En la Pi `ls -l /dev/serial0`; el registro (`journalctl -u banda -f`) muestra `No se pudo abrir ...` si el puerto no existe. Revisa que la UART esté habilitada ([rpi/README.md](../rpi/README.md)) |
| La red falla durante la demo | El ESP32 **sigue clasificando** con su tabla local y guarda las piezas pendientes; al volver la red llegan al historial marcadas como tardías. Mientras tanto, la banda se puede operar desde el Monitor Serial del ESP32 por USB (115200 baudios): `r` arranca o restablece, `e` es paro de emergencia, `s` muestra el estado |
| El botón **Arrancar** no responde | El comando necesita enlace: mira la razón que muestra la vista bajo el botón. Con el enlace caído usa `r` en el Monitor Serial |
| La banda se detuvo con **Error** | Atasco o pieza que no llegó a la salida: retira la pieza, comprueba que no quede nada frente a los sensores y pulsa **Restablecer** |
| Una pieza va a Rechazo con `Sin lectura` | La etiqueta no quedó a 2 cm o menos del RC522 al detenerse la banda: reposiciona el lector o la pieza |
| Una pieza buena va a Rechazo `Sin registro` | La etiqueta no está registrada: regístrala (paso 5) |
| El ESP32 se reinicia al mover servos o motor | Alimentación: revisa la fuente de 3 A, el capacitor de 1000 µF y la tierra común ([hardware.md](hardware.md)) |
| Para detener todo de inmediato | **Paro de emergencia** en el panel o `e` en el Monitor Serial. Si el programa se trabara, desconecta la alimentación de potencia: no hay paro físico |

## 7. Al terminar

- [ ] Descarga el CSV del historial desde operación (**Descargar CSV**) como evidencia.
- [ ] Pulsa **Paro de emergencia** o apaga la fuente de potencia antes de manipular la banda.
- [ ] Apaga la Pi con `sudo shutdown now` y espera a que se apague antes de quitarle la energía.
