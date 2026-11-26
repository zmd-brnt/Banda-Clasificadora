# Banda clasificadora con NFC

Banda transportadora que clasifica piezas según la etiqueta NFC que llevan. Un ESP32 controla la banda en tiempo real, una Raspberry Pi guarda el historial y sirve un panel web, y desde el panel se opera el sistema.

Proyecto de Sistemas Embebidos (noveno semestre). El software está probado en la PC (pruebas automáticas y un ESP32 emulado). **Falta la validación completa con el hardware montado** y medir los valores marcados `[PROVISIONAL]` en [`config.h`](firmware/banda_clasificadora/config.h).

## Cómo funciona

```
 Pieza con etiqueta NFC
        │
        ▼
 ┌───────────────┐   UART 115200   ┌────────────────────┐    HTTP / SSE    ┌──────────────────┐
 │ ESP32         │◄───────────────►│ Raspberry Pi       │◄────────────────►│ Navegador        │
 │ banda, HC-SR04│  tramas con     │ SQLite + servidor  │  puerto 8080     │ presentación     │
 │ RC522, 2 servos│ checksum       │ (rpi/servidor.py)  │                  │ operación        │
 └───────────────┘                 └────────────────────┘                  └──────────────────┘
```

1. El HC-SR04 de inspección detecta la pieza y el ESP32 detiene la banda.
2. El RC522 lee el UID de la etiqueta y el ESP32 busca la categoría en su tabla local.
3. Dos servos forman la compuerta: categoría A a la izquierda, B a la derecha, rechazo de frente.
4. El HC-SR04 de salida confirma que la pieza pasó; el ESP32 la cuenta y la reporta a la Pi.

El ESP32 clasifica aunque la Pi esté apagada: guarda la tabla y los eventos pendientes en memoria no volátil y los reenvía al reconectar.

## Inicio rápido

1. Cablea y prueba cada módulo en el orden de [docs/pruebas.md](docs/pruebas.md). Cableado y pines: [docs/hardware.md](docs/hardware.md).
2. Carga el firmware en el ESP32 ([firmware/README.md](firmware/README.md)).
3. En la Raspberry Pi, desde la carpeta del repositorio: `cd rpi && python3 servidor.py` ([rpi/README.md](rpi/README.md)).
4. Abre `http://<ip-pi>:8080/` (presentación) o `http://<ip-pi>:8080/operacion.html` (operación). Detalle en [docs/panel-web.md](docs/panel-web.md).
5. Registra las etiquetas en la vista de operación y pulsa **Arrancar**. El ESP32 siempre empieza en `PAUSA`.

La lista para el día de la presentación está en [docs/demo.md](docs/demo.md).

## Documentación

| Tema | Documento |
| --- | --- |
| Componentes, alimentación, pines y cableado | [docs/hardware.md](docs/hardware.md) |
| Estados, transiciones y tiempos del ciclo | [docs/maquina-de-estados.md](docs/maquina-de-estados.md) |
| Tramas UART entre el ESP32 y la Pi | [docs/protocolo-uart.md](docs/protocolo-uart.md) |
| Panel web: vistas, API HTTP y SSE | [docs/panel-web.md](docs/panel-web.md) |
| Orden de pruebas y pruebas automáticas | [docs/pruebas.md](docs/pruebas.md) |
| Lista de verificación de la demo | [docs/demo.md](docs/demo.md) |
| Documentos anteriores (solo consulta, pueden estar desfasados) | [Avance 2](docs/historico/Avance2ProyectoFinal_Equipo%2007.md), [plan de trabajo](docs/historico/plan-de-trabajo-equipo.md), [junta del 15-nov](docs/historico/Junta15Nov.md) |

## Mapa del repositorio

| Carpeta | Contenido |
| --- | --- |
| [`firmware/`](firmware/README.md) | Programa del ESP32 y pruebas de su lógica pura en la PC |
| [`rpi/`](rpi/README.md) | Servidor de la Raspberry Pi, base de datos, emulador del ESP32 y pruebas |
| `web/` | Panel web (HTML, CSS y JavaScript sin dependencias externas; funciona sin internet) |
| [`pruebas/`](pruebas/README.md) | Sketches de prueba por módulo, prueba de integración y pruebas del panel |
| `docs/` | Documentación (esta tabla) y `docs/superpowers/` con el diseño y el plan de la última etapa |
