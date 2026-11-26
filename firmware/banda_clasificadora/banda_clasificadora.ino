// Banda clasificadora de objetos por NFC — firmware del ESP32 (sistema completo)
//
// El ESP32 es el nodo de tiempo real: detecta la pieza con los HC-SR04, detiene la banda,
// lee el UID con el RC522, consulta su tabla local, mueve la compuerta, confirma la salida,
// cuenta y reporta a la Raspberry Pi por UART. Clasifica aunque la Raspberry Pi no este.
//
// Documentacion:
//   firmware/README.md          como compilar, cargar, calibrar y probar
//   docs/maquina-de-estados.md  estados y transiciones
//   docs/protocolo-uart.md      tramas con la Raspberry Pi
//   docs/conexiones.md          cableado
//
// Archivos:
//   config.h       pines, tiempos y umbrales ([PROVISIONAL] = falta medirlo)
//   protocolo.*    tramas y checksum (logica pura, probada en firmware/test)
//   tabla.*        tabla local UID -> categoria (logica pura, probada)
//   pendientes.*   eventos sin ACK (logica pura, probada)
//   deteccion.*    distancia y filtro de presencia (logica pura, probada)
//   ultrasonico.*  dos HC-SR04 con interrupciones
//   actuadores.*   motor (TB6612) y compuerta (servo)
//   interfaz.*     driver STBY, LEDs, buzzer
//   nfc.*          RC522
//   enlace.*       UART con la Raspberry Pi
//
// Biblioteca externa: MFRC522 (miguelbalboa).

#include <Preferences.h>
#include <esp_system.h>

#include "actuadores.h"
#include "config.h"
#include "enlace.h"
#include "interfaz.h"
#include "nfc.h"
#include "tabla.h"
#include "ultrasonico.h"

// ================================================================ Estados

// Los nombres son los que se envian en la trama ESTADO y los que muestra el panel web.
enum Estado {
  PAUSA,               // banda detenida esperando Arrancar en el panel o 'r' en el Monitor (al encender)
  ESPERA,              // banda en marcha, sin pieza en inspeccion
  LECTURA_NFC,         // banda detenida, leyendo la etiqueta (maximo 1.5 s)
  CLASIFICANDO,        // compuerta moviendose a su posicion
  LIBERA_INSPECCION,   // banda en marcha, la pieza debe salir de la zona de inspeccion
  CONFIRMA_SALIDA,     // esperando que la pieza pase por el sensor de salida
  RETORNO,             // la pieza paso; la compuerta vuelve al centro tras RETORNO_CENTRO_MS
  PAUSA_CONTENEDOR,    // el contenedor destino esta lleno: banda detenida hasta vaciarlo
  ERROR,               // atasco o pieza que no llego a la salida
  EMERGENCIA,          // paro de emergencia
};
const char* const NOMBRE_ESTADO[] = {"PAUSA", "ESPERA", "LECTURA_NFC", "CLASIFICANDO",
                                     "LIBERA_INSPECCION", "CONFIRMA_SALIDA", "RETORNO",
                                     "PAUSA_CONTENEDOR", "ERROR", "EMERGENCIA"};

// ================================================================ Objetos

Ultrasonicos sensores;
Motor motor;
Compuerta compuerta;
DriverMotor driver;
Avisos avisos;
LectorNfc nfc;
Enlace enlace;
TablaLocal tabla;
Preferences prefs;

// ================================================================ Datos persistentes (NVS)

struct Conteo {
  uint32_t a, b, r, sinLectura;
};
Conteo conteo = {0, 0, 0, 0};
uint32_t secuencia = 0;
uint16_t contenido[3] = {0, 0, 0};   // piezas en cada contenedor desde el ultimo vaciado
uint16_t capacidad[3] = {CAPACIDAD_INICIAL, CAPACIDAD_INICIAL, CAPACIDAD_INICIAL};

// ================================================================ Estado del ciclo

Estado estado = PAUSA;
unsigned long tEstado = 0;
unsigned long tDeteccion = 0;     // inicio de la pieza (para ciclo_ms)
unsigned long tPrimeraDeteccion = 0;
unsigned long tSalida = 0;
unsigned long tUltimaLectura = 0;
bool salidaVista = false;
bool avisoJuntas = false;
bool avisoSalidaInesperada = false;

char uidActual[MAX_UID + 1] = "-";
char categoriaActual = 'R';
uint8_t motivoActual = MOTIVO_OK;
bool verDistancias = false;
char ultimoUid[MAX_UID + 1] = "";   // ultima etiqueta leida (para registrarla con a/b/n)
unsigned long tSondeoNfc = 0;
unsigned long tEtiquetaVista = 0;   // ultima vez que el RC522 vio una etiqueta
unsigned long tGiroPrueba = 0;      // 0 = sin giro de prueba pendiente de regresar al centro

// ================================================================ Utilidades

int indice(char cat) { return cat == 'A' ? 0 : cat == 'B' ? 1 : 2; }

void guardarContadores() {
  prefs.putUInt("seq", secuencia);
  prefs.putBytes("conteo", &conteo, sizeof(conteo));
  prefs.putBytes("contenido", contenido, sizeof(contenido));
}

// Se llama solo al AGREGAR un evento a la cola (no al recibir su ACK; ver enlace.cpp).
void guardarPendientes() { prefs.putBytes("pend", enlace.cola().datos(), ColaPendientes::tamDatos()); }

// Verde = operacion normal, amarillo = espera/pausa, rojo = error o emergencia.
void ledsSegunEstado() {
  bool rojo = estado == ERROR || estado == EMERGENCIA;
  bool amarillo = estado == PAUSA || estado == PAUSA_CONTENEDOR;
  avisos.leds(!rojo && !amarillo, amarillo, rojo);
}

void cambiarEstado(Estado nuevo) {
  estado = nuevo;
  tEstado = millis();
  enlace.estado(NOMBRE_ESTADO[nuevo]);
  ledsSegunEstado();
}

// Guarda la tabla local en NVS con el mismo formato que SYNC: "<version>,<uid>=<cat>;..."
void guardarTabla() {
  String s = String((unsigned long)tabla.version()) + ",";
  for (int i = 0; i < tabla.cantidad(); i++) {
    if (i > 0) s += ";";
    s += tabla.en(i).uid;
    s += "=";
    s += tabla.en(i).categoria;
  }
  prefs.putString("tabla", s);
}

void enviarContenedores() { enlace.contenedores(contenido, capacidad); }

// ================================================================ Errores y emergencia

void entrarEmergencia(const char* origen) {
  motor.detener();          // paro por software (panel web o Monitor Serial): PWM = 0
  compuerta.posicionar('R');
  avisos.buzzer(BUZZER_INTERMITENTE);
  Serial.printf("\n!! PARO DE EMERGENCIA (%s): banda detenida y compuerta al centro.\n", origen);
  Serial.println("!! La pieza en curso NO se registra. Pulsa Arrancar en el panel o 'r' en el Monitor Serial.");
  enlace.alerta("EMERGENCIA", origen);
  cambiarEstado(EMERGENCIA);
}

void entrarError(const char* codigo, const char* detalle, const char* explicacion) {
  motor.detener();
  compuerta.posicionar('R');
  avisos.buzzer(BUZZER_INTERMITENTE);
  Serial.printf("\n!! %s: %s\n", codigo, explicacion);
  Serial.println("!! Banda detenida. Retira la pieza. Pulsa Arrancar en el panel o 'r' en el Monitor Serial.");
  enlace.alerta(codigo, detalle);
  cambiarEstado(ERROR);
}

// Arrancar / Restablecer: comando RESTABLECER del panel (origen "PANEL") o tecla 'r' del Monitor
// Serial (origen "MONITOR"). Solo actua en PAUSA, ERROR y EMERGENCIA.
void restablecer(const char* origen) {
  switch (estado) {
    case PAUSA:
      Serial.printf(">> Arranque (%s): banda en marcha.\n", origen);
      enlace.alerta("ARRANQUE", origen);
      tPrimeraDeteccion = 0;
      motor.iniciar(PWM_BANDA_PCT);
      cambiarEstado(ESPERA);
      return;

    case ERROR:
    case EMERGENCIA:
      if (sensores.presente(SENSOR_INSPECCION) || sensores.presente(SENSOR_SALIDA)) {
        Serial.println("Todavia hay una pieza frente a un sensor: retirala primero.");
        avisos.buzzer(BUZZER_CORTO);
        enlace.alerta("RESTABLECER_RECHAZADO", "PIEZA_PRESENTE");
        return;
      }
      avisos.buzzer(BUZZER_APAGADO);
      compuerta.posicionar('R');
      enlace.alerta("RESTABLECIDO", origen);
      Serial.printf(">> Restablecido (%s): banda en marcha.\n", origen);
      tPrimeraDeteccion = 0;
      avisoJuntas = false;
      motor.iniciar(PWM_BANDA_PCT);
      cambiarEstado(ESPERA);
      return;

    default:
      Serial.println("No hay nada que restablecer en este estado.");
      enlace.alerta("RESTABLECER_RECHAZADO", "ESTADO");
  }
}

// Vacia el contenedor de la categoria. Si el ciclo estaba en PAUSA_CONTENEDOR, continua solo en la
// siguiente vuelta de cicloClasificacion() porque ya hay espacio.
void vaciarContenedor(char categoria) {
  contenido[indice(categoria)] = 0;
  guardarContadores();
  enviarContenedores();
}

// ================================================================ Comandos de la Raspberry Pi

void alRecibirComando(const proto::Comando& c) {
  switch (c.tipo) {
    case proto::CMD_SYNC: {
      if (tabla.cargar(c.datos)) {
        prefs.putString("tabla", c.datos);
        Serial.printf(">> SYNC aplicado: v%lu, %d etiquetas\n", (unsigned long)tabla.version(), tabla.cantidad());
        char det[12];
        snprintf(det, sizeof(det), "%lu", (unsigned long)tabla.version());
        enlace.alerta("SYNC_OK", det);
      } else {
        Serial.println("  SYNC con formato invalido: se conserva la tabla anterior");
        enlace.alerta("SYNC_INVALIDO");
      }
      break;
    }
    case proto::CMD_VACIADO: {
      vaciarContenedor(c.categoria);
      Serial.printf(">> Contenedor %c vaciado (desde el panel)\n", c.categoria);
      break;
    }
    case proto::CMD_CAPACIDAD: {
      int i = indice(c.categoria);
      capacidad[i] = (uint16_t)c.numero;
      prefs.putBytes("capacidad", capacidad, sizeof(capacidad));
      enviarContenedores();
      Serial.printf(">> Capacidad del contenedor %c = %u\n", c.categoria, capacidad[i]);
      break;
    }
    case proto::CMD_PARO:
      if (estado != EMERGENCIA) entrarEmergencia("PANEL");
      break;
    case proto::CMD_RESTABLECER:
      restablecer("PANEL");
      break;
    default:
      break;
  }
}

// ================================================================ Ciclo de clasificacion

void iniciarClasificacion() {
  compuerta.posicionar(categoriaActual);
  Serial.printf("  Compuerta -> %s\n", categoriaActual == 'A'   ? "izquierda (A)"
                                       : categoriaActual == 'B' ? "derecha (B)"
                                                                : "centro (rechazo)");
  cambiarEstado(CLASIFICANDO);
}

void registrarPieza() {
  uint32_t ciclo = millis() - tDeteccion;
  secuencia++;
  if (categoriaActual == 'A') conteo.a++;
  else if (categoriaActual == 'B') conteo.b++;
  else conteo.r++;
  if (motivoActual == MOTIVO_SIN_LECTURA) conteo.sinLectura++;
  int i = indice(categoriaActual);
  if (contenido[i] < 0xFFFF) contenido[i]++;
  guardarContadores();

  Serial.printf("  [Salida] Paso confirmado. Ciclo %lu ms. seq %lu. A/B/R: %lu / %lu / %lu\n",
                (unsigned long)ciclo, (unsigned long)secuencia, (unsigned long)conteo.a,
                (unsigned long)conteo.b, (unsigned long)conteo.r);
  enlace.pieza(secuencia, uidActual, categoriaActual, motivoActual, ciclo);
  enviarContenedores();

}

// Otra pieza llega a inspeccion mientras la anterior no ha terminado.
void vigilarPiezasJuntas() {
  if (avisoJuntas || !sensores.presente(SENSOR_INSPECCION)) return;
  avisoJuntas = true;
  Serial.println("  ADVERTENCIA: llego otra pieza antes de terminar la anterior (piezas muy juntas).");
  enlace.alerta("PIEZAS_JUNTAS");
  avisos.buzzer(BUZZER_CORTO);
}

void cicloClasificacion() {
  unsigned long enEstado = millis() - tEstado;

  switch (estado) {
    case PAUSA:
    case ERROR:
    case EMERGENCIA:
      break;   // se sale con restablecer()

    case ESPERA:
      // Pieza en la salida sin haber pasado por inspeccion (el sensor de inspeccion no la vio)
      if (sensores.presente(SENSOR_SALIDA)) {
        if (!avisoSalidaInesperada) {
          avisoSalidaInesperada = true;
          Serial.println("  ADVERTENCIA: pieza en la salida sin pasar por inspeccion (no se registra).");
          enlace.alerta("SALIDA_INESPERADA");
        }
      } else {
        avisoSalidaInesperada = false;
      }

      if (!sensores.presente(SENSOR_INSPECCION)) {
        tPrimeraDeteccion = 0;
        break;
      }
      if (tPrimeraDeteccion == 0) tPrimeraDeteccion = millis();

      motor.detener();
      tDeteccion = tPrimeraDeteccion;
      tPrimeraDeteccion = 0;
      avisoJuntas = false;
      strcpy(uidActual, "-");
      Serial.printf("\n[Inspeccion] Pieza detectada a %.1f cm. Banda detenida. Leyendo NFC...\n",
                    sensores.distancia(SENSOR_INSPECCION));
      cambiarEstado(LECTURA_NFC);
      break;

    case LECTURA_NFC: {
      bool leido = false;
      if (millis() - tUltimaLectura >= NFC_SONDEO_LECTURA_MS) {
        tUltimaLectura = millis();
        leido = nfc.leerUid(uidActual);
      }
      if (leido) {
        strcpy(ultimoUid, uidActual);   // queda lista para registrarla con a/b/n
        char cat = tabla.buscar(uidActual);
        categoriaActual = cat ? cat : 'R';
        motivoActual = cat ? MOTIVO_OK : MOTIVO_NO_REGISTRADA;
      } else if (enEstado >= LECTURA_NFC_MS) {
        strcpy(uidActual, "-");
        categoriaActual = 'R';
        motivoActual = MOTIVO_SIN_LECTURA;
      } else {
        break;   // seguir intentando
      }
      Serial.printf("  UID %s (%lu ms) -> categoria %c, %s\n", uidActual, enEstado, categoriaActual,
                    nombreMotivo(motivoActual));
      enlace.lectura(uidActual, categoriaActual, motivoActual);

      int i = indice(categoriaActual);
      if (contenido[i] >= capacidad[i]) {
        char det[2] = {categoriaActual, '\0'};
        Serial.printf("  Contenedor %c lleno (%u/%u): banda en pausa hasta vaciarlo.\n", categoriaActual,
                      contenido[i], capacidad[i]);
        enlace.alerta("CONTENEDOR_LLENO", det);
        avisos.buzzer(BUZZER_DOBLE);
        cambiarEstado(PAUSA_CONTENEDOR);
      } else {
        iniciarClasificacion();
      }
      break;
    }

    case PAUSA_CONTENEDOR: {
      int i = indice(categoriaActual);
      if (contenido[i] < capacidad[i]) {
        Serial.println("  Contenedor con espacio: se continua.");
        iniciarClasificacion();
      }
      break;
    }

    case CLASIFICANDO:
      if (enEstado >= SERVO_MS) {
        motor.iniciar(PWM_BANDA_PCT);
        cambiarEstado(LIBERA_INSPECCION);
      }
      break;

    case LIBERA_INSPECCION:
      if (!sensores.presente(SENSOR_INSPECCION)) {
        salidaVista = false;
        cambiarEstado(CONFIRMA_SALIDA);
      } else if (enEstado >= ATASCO_MS) {
        entrarError("ATASCO", "INSPECCION", "la pieza no salio de la zona de inspeccion.");
      }
      break;

    case CONFIRMA_SALIDA:
      vigilarPiezasJuntas();
      if (sensores.presente(SENSOR_SALIDA)) {
        if (!salidaVista) {
          salidaVista = true;
          tSalida = millis();
        } else if (millis() - tSalida >= ATASCO_MS) {
          entrarError("ATASCO", "SALIDA", "la pieza se quedo frente al sensor de salida.");
        }
      } else if (salidaVista) {
        registrarPieza();
        cambiarEstado(RETORNO);
      } else if (enEstado >= SALIDA_TIMEOUT_MS) {
        // El servo no informa su posicion: si la pieza no llega a la salida, no sabemos donde quedo
        entrarError("SIN_SALIDA", nullptr, "la pieza no llego al sensor de salida a tiempo.");
      }
      break;

    case RETORNO:
      vigilarPiezasJuntas();
      if (enEstado >= RETORNO_CENTRO_MS) {
        compuerta.posicionar('R');
        cambiarEstado(ESPERA);
      }
      break;
  }
}

// ================================================================ Monitor Serial

void imprimirTabla() {
  Serial.printf("Tabla local v%lu (%d etiquetas):\n", (unsigned long)tabla.version(), tabla.cantidad());
  for (int i = 0; i < tabla.cantidad(); i++) {
    Serial.printf("  %s -> %c\n", tabla.en(i).uid, tabla.en(i).categoria);
  }
}

void imprimirEstado() {
  Serial.println("--- Estado ---");
  Serial.printf("  Ciclo: %s   Motor: %s   Compuerta: %c\n", NOMBRE_ESTADO[estado],
                motor.enMarcha() ? "en marcha" : "detenido", compuerta.posicion());
  Serial.printf("  RC522: %s (0x%02X)\n", nfc.ok() ? "OK" : "FALLA", nfc.version());
  Serial.printf("  Inspeccion: %s (%.1f cm)   Salida: %s (%.1f cm)\n",
                sensores.presente(SENSOR_INSPECCION) ? "PIEZA" : "libre", sensores.distancia(SENSOR_INSPECCION),
                sensores.presente(SENSOR_SALIDA) ? "PIEZA" : "libre", sensores.distancia(SENSOR_SALIDA));
  Serial.printf("  Enlace: %s   ultimo seq: %lu   pendientes: %d   tramas invalidas: %lu\n",
                enlace.activo() ? "ACTIVO" : "CAIDO", (unsigned long)secuencia, enlace.cola().cantidad(),
                (unsigned long)enlace.tramasInvalidas());
  Serial.printf("  Tabla v%lu (%d etiquetas)\n", (unsigned long)tabla.version(), tabla.cantidad());
  Serial.printf("  Conteo A/B/R: %lu / %lu / %lu (sin leer %lu)\n", (unsigned long)conteo.a,
                (unsigned long)conteo.b, (unsigned long)conteo.r, (unsigned long)conteo.sinLectura);
  Serial.printf("  Contenedores A %u/%u  B %u/%u  R %u/%u\n", contenido[0], capacidad[0], contenido[1],
                capacidad[1], contenido[2], capacidad[2]);
}

void atenderMonitor() {
  if (!Serial.available()) return;
  char c = Serial.read();
  switch (c) {
    case 's': imprimirEstado(); break;
    case 't': imprimirTabla(); break;
    case 'r': restablecer("MONITOR"); break;   // equivale a Arrancar/Restablecer del panel
    case 'v':
      if (estado == PAUSA_CONTENEDOR) {
        vaciarContenedor(categoriaActual);
        Serial.printf(">> Contenedor %c vaciado (Monitor Serial)\n", categoriaActual);
      } else {
        Serial.println("Solo se vacia con un contenedor lleno; desde el panel usa Vaciar.");
      }
      break;
    case 'e':
      if (estado != EMERGENCIA) entrarEmergencia("MONITOR");
      break;
    case 'l':
      enlace.verRutinarias = !enlace.verRutinarias;
      Serial.println(enlace.verRutinarias ? "Tramas rutinarias visibles" : "Tramas rutinarias ocultas");
      break;
    case 'd':
      verDistancias = !verDistancias;
      Serial.printf(verDistancias ? "Distancias visibles (cada %d ms)\n" : "Distancias ocultas\n", DISTANCIAS_MS);
      break;
    case 'a': registrarEtiqueta('A'); break;   // ultima etiqueta leida -> izquierda
    case 'b': registrarEtiqueta('B'); break;   // -> derecha
    case 'n': registrarEtiqueta('R'); break;   // -> rechazo (centro)
    case 'i': compuerta.posicionar('A'); tGiroPrueba = millis(); Serial.println("Compuerta -> izquierda (prueba)"); break;
    case 'o': compuerta.posicionar('B'); tGiroPrueba = millis(); Serial.println("Compuerta -> derecha (prueba)"); break;
    case 'c': compuerta.posicionar('R'); tGiroPrueba = 0; Serial.println("Compuerta -> centro"); break;
    case 'x':
      tabla.limpiar();
      guardarTabla();
      ultimoUid[0] = '\0';
      Serial.println(">> Tabla local borrada: todas las etiquetas iran a rechazo.");
      break;
    case 'h':
    case '?':
      Serial.println("Comandos: r=arranque/restablecer  e=emergencia  v=vaciar contenedor lleno  s=estado");
      Serial.println("          d=distancias  t=tabla");
      Serial.println("          a=etiqueta->A(izq)  b=etiqueta->B(der)  n=etiqueta->rechazo  x=borrar tabla");
      Serial.println("          i=servos izq  o=servos der  c=servos centro (prueba manual)");
      Serial.println("          l=tramas UART (solo con Raspberry Pi)");
      break;
  }
}

// Modo solo ESP32: con la banda parada o en espera, acercar una etiqueta al RC522 muestra su UID
// y la deja lista para registrarla con a/b/n.
void sondearEtiquetas() {
#if MODO_SOLO_ESP32
  if (estado != PAUSA && estado != ESPERA) return;
  if (millis() - tSondeoNfc < NFC_SONDEO_MS) return;
  tSondeoNfc = millis();
  // Pasados 1.5 s del giro de prueba, la compuerta regresa al centro
  if (tGiroPrueba && millis() - tGiroPrueba >= GIRO_PRUEBA_MS) {
    compuerta.posicionar('R');
    tGiroPrueba = 0;
  }
  char uid[MAX_UID + 1];
  if (!nfc.leerUid(uid)) return;
  bool mismaPresentacion = strcmp(uid, ultimoUid) == 0 && millis() - tEtiquetaVista < MISMA_ETIQUETA_MS;
  tEtiquetaVista = millis();
  if (mismaPresentacion) return;   // la misma etiqueta sigue frente al lector
  strcpy(ultimoUid, uid);
  char cat = tabla.buscar(uid);
  // Prueba de compuerta: la etiqueta mueve los servos aunque no haya pieza en inspeccion
  compuerta.posicionar(cat ? cat : 'R');
  tGiroPrueba = millis();
  Serial.printf("  [NFC] Etiqueta %s -> %s. Compuerta de prueba. Registrar: a=izq b=der n=rechazo\n", uid,
                cat ? (cat == 'A' ? "A (izquierda)" : cat == 'B' ? "B (derecha)" : "R (rechazo)") : "NO registrada");
#endif
}

void registrarEtiqueta(char cat) {
  if (ultimoUid[0] == '\0') {
    Serial.println("Primero acerca una etiqueta al RC522 (con la banda en PAUSA o ESPERA).");
    return;
  }
  if (!tabla.asignar(ultimoUid, cat)) {
    Serial.println("No se pudo registrar (tabla llena: maximo 32 etiquetas).");
    return;
  }
  guardarTabla();
  Serial.printf(">> %s registrada como %c. Tabla: %d etiquetas.\n", ultimoUid, cat, tabla.cantidad());
}

void mostrarDistancias() {
  static unsigned long t = 0;
  if (!verDistancias || millis() - t < DISTANCIAS_MS) return;
  t = millis();
  Serial.printf("  [HC-SR04] inspeccion %.1f cm %s | salida %.1f cm %s\n", sensores.distancia(SENSOR_INSPECCION),
                sensores.presente(SENSOR_INSPECCION) ? "PIEZA" : "libre", sensores.distancia(SENSOR_SALIDA),
                sensores.presente(SENSOR_SALIDA) ? "PIEZA" : "libre");
}

// ================================================================ Arranque

const char* motivoReinicio() {
  switch (esp_reset_reason()) {
    case ESP_RST_POWERON: return "ENCENDIDO";
    case ESP_RST_EXT: return "EXTERNO";
    case ESP_RST_SW: return "SOFTWARE";
    case ESP_RST_PANIC: return "PANICO";
    case ESP_RST_INT_WDT:
    case ESP_RST_TASK_WDT:
    case ESP_RST_WDT: return "WATCHDOG";
    case ESP_RST_BROWNOUT: return "BROWNOUT";   // caida de voltaje
    default: return "OTRO";
  }
}

void cargarMemoria() {
  if (!prefs.begin("banda", false)) {
    Serial.println("ADVERTENCIA: no se pudo abrir la memoria NVS; no se guardaran contadores ni tabla.");
  }
  secuencia = prefs.getUInt("seq", 0);
  if (prefs.getBytesLength("conteo") == sizeof(conteo)) prefs.getBytes("conteo", &conteo, sizeof(conteo));
  if (prefs.getBytesLength("contenido") == sizeof(contenido)) prefs.getBytes("contenido", contenido, sizeof(contenido));
  if (prefs.getBytesLength("capacidad") == sizeof(capacidad)) prefs.getBytes("capacidad", capacidad, sizeof(capacidad));
#if !MODO_SOLO_ESP32
  if (prefs.getBytesLength("pend") == ColaPendientes::tamDatos()) {
    prefs.getBytes("pend", enlace.cola().datos(), ColaPendientes::tamDatos());
  }
#endif
  String guardada = prefs.getString("tabla", "");
  if (guardada.length() > 0 && tabla.cargar(guardada.c_str())) {
    Serial.print("Tabla recuperada de memoria. ");
    imprimirTabla();
  } else {
    Serial.println("Sin tabla guardada: todas las piezas iran a rechazo hasta registrar etiquetas (a/b) o recibir SYNC.");
  }
  Serial.printf("Memoria: ultimo seq %lu, A/B/R %lu/%lu/%lu, %d pendientes sin ACK\n", (unsigned long)secuencia,
                (unsigned long)conteo.a, (unsigned long)conteo.b, (unsigned long)conteo.r,
                enlace.cola().cantidad());
}

void setup() {
  Serial.begin(115200);

  // Primero lo que mueve cosas, en estado seguro
  motor.begin();          // PWM = 0
  compuerta.begin();      // centro
  avisos.begin();
  driver.begin();         // habilita STBY: el motor sigue parado porque PWM = 0
  delay(200);

  Serial.println();
  Serial.println("=== Banda clasificadora NFC — ESP32 ===");
  const char* motivo = motivoReinicio();
  Serial.printf("Motivo del reinicio: %s\n", motivo);

  cargarMemoria();
  enlace.begin(alRecibirComando, guardarPendientes);
  enlace.alerta("REINICIO", motivo);

  if (nfc.begin()) {
    Serial.printf("RC522 OK (firmware 0x%02X).\n", nfc.version());
  } else {
    Serial.printf("ERROR: no se detecta el RC522 (0x%02X). Todas las piezas iran a rechazo SIN_LECTURA.\n",
                  nfc.version());
    enlace.alerta("NFC_FALLA");
  }

  sensores.begin();

  cambiarEstado(PAUSA);
  enviarContenedores();

#if MODO_SOLO_ESP32
  Serial.println("MODO SOLO ESP32 (sin Raspberry Pi). Acerca etiquetas al RC522 para registrarlas.");
#endif
  Serial.println("Banda detenida. Pulsa Arrancar en el panel o 'r' en el Monitor Serial. 'h' = ayuda.");

  enableLoopWDT();   // si loop() se traba mas de ~5 s, el watchdog reinicia el ESP32
}

void loop() {
  sensores.actualizar();
  enlace.actualizar(tabla.version(), secuencia);
  if (enlace.acabaDeConectar()) {
    enlace.estado(NOMBRE_ESTADO[estado]);
    enviarContenedores();
  }

  cicloClasificacion();

  avisos.actualizar();
  atenderMonitor();
  sondearEtiquetas();
  mostrarDistancias();
}
