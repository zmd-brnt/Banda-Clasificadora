# Prueba de punta a punta del panel web

Levanta el ESP32 emulado (`rpi/emulador_esp32.py`), el servidor de la Pi (`rpi/servidor.py`) y
recorre el panel con Chromium (Playwright): presentación, operación, ciclo completo,
recarga a mitad de ciclo, contenedor lleno, paro de emergencia, caída del servidor y ausencia de
peticiones externas.

## Requisitos

- Python 3 y Node.js en el computador de desarrollo (no en la Pi).
- Playwright con Chromium. Se toma del skill `playwright-skill` de Claude Code
  (`~/.claude/plugins/cache/*/playwright-skill/*/skills/playwright-skill`, con `node_modules`).
  Si no existe, `correr.sh` termina con un mensaje.
- El puerto 8091 libre.

## Cómo correr

```
bash pruebas/panel_web/correr.sh
```

Cada caso imprime `ok` o `FALLA`; el código de salida es distinto de cero si alguno falla.
Las capturas quedan en `pruebas/panel_web/capturas/` (ignorada por git). El emulador y el servidor
se apagan al terminar, incluso si algo falla. Las pruebas unitarias de JS están en `unit/`
(`node --test pruebas/panel_web/unit/*.mjs`).
