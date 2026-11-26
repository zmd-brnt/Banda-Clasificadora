#!/usr/bin/env bash
# Prueba de punta a punta del panel: emulador + servidor + Playwright.
# Uso: bash pruebas/panel_web/correr.sh
set -u
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$AQUI/../.." && pwd)"
PUERTO=8091

PW=$(ls -d "$HOME"/.claude/plugins/cache/*/playwright-skill/*/skills/playwright-skill 2>/dev/null | head -1)
if [ -z "$PW" ] || [ ! -d "$PW/node_modules/playwright" ]; then
  echo "ERROR: no se encontro Playwright (skill playwright-skill con node_modules). Ver pruebas/panel_web/README.md" >&2
  exit 2
fi
if (exec 3<>"/dev/tcp/127.0.0.1/$PUERTO") 2>/dev/null; then
  echo "ERROR: el puerto $PUERTO ya esta ocupado; cierra el proceso que lo usa y reintenta" >&2
  exit 2
fi

TMP=$(mktemp -d)
mkdir -p "$AQUI/capturas"
SERVIDOR_PID_ARCHIVO="$TMP/servidor.pid"
EMU_PID=""
apagar() {
  [ -f "$SERVIDOR_PID_ARCHIVO" ] && kill "$(cat "$SERVIDOR_PID_ARCHIVO")" 2>/dev/null
  [ -n "$EMU_PID" ] && kill "$EMU_PID" 2>/dev/null
  wait 2>/dev/null
  rm -rf "$TMP"
}
trap apagar EXIT INT TERM

# El emulador lee la entrada estandar para sus teclas: se le da una tuberia que no se cierra.
tail -f /dev/null | python3 "$RAIZ/rpi/emulador_esp32.py" --intervalo 3 --puerto-fijo "$TMP/esp32" >"$TMP/emulador.log" 2>&1 &
EMU_PID=$!
for _ in $(seq 50); do [ -e "$TMP/esp32" ] && break; sleep 0.1; done
[ -e "$TMP/esp32" ] || { echo "ERROR: el emulador no creo el puerto virtual" >&2; cat "$TMP/emulador.log" >&2; exit 2; }

export SERVIDOR_CMD="python3 $RAIZ/rpi/servidor.py --puerto $TMP/esp32 --db $TMP/banda.db --http $PUERTO"
export SERVIDOR_PID_ARCHIVO SERVIDOR_LOG="$TMP/servidor.log" PUERTO
export CAPTURAS="$AQUI/capturas"
$SERVIDOR_CMD >"$SERVIDOR_LOG" 2>&1 &
echo $! >"$SERVIDOR_PID_ARCHIVO"

NODE_PATH="$PW/node_modules" node "$AQUI/e2e.mjs"
CODIGO=$?
[ $CODIGO -ne 0 ] && { echo "--- servidor.log"; tail -20 "$SERVIDOR_LOG"; echo "--- emulador.log"; tail -20 "$TMP/emulador.log"; }
exit $CODIGO
