"""Pruebas del supervisor para el panel: pieza actual, estado_desde, RESTABLECER e instantanea liviana."""

import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from banda import protocolo                        # noqa: E402
from banda.db import BaseDatos                     # noqa: E402
from banda.supervisor import Supervisor            # noqa: E402

UID = "04A31FB26C8000"


class TestSupervisorPanel(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.db = BaseDatos(os.path.join(self.dir.name, "p.db"))
        self.escrito = []
        self.sup = Supervisor(self.db, self.escrito.append)
        self.eventos = self.sup.suscribir()

    def tearDown(self):
        self.db.cerrar()
        self.dir.cleanup()

    def rx(self, cuerpo):
        self.sup.procesar_linea(protocolo.trama(cuerpo).decode())

    def vaciar_eventos(self):
        r = []
        while not self.eventos.empty():
            r.append(self.eventos.get_nowait())
        return r

    def test_lectura_publica_y_guarda(self):
        self.db.registrar_etiqueta(UID, "Engrane 1", "A")
        self.rx(f"LECTURA,{UID},A,OK")
        lecturas = [e for e in self.vaciar_eventos() if e["tipo"] == "LECTURA"]
        self.assertEqual(len(lecturas), 1)
        self.assertEqual(lecturas[0]["nombre"], "Engrane 1")
        self.assertEqual(lecturas[0]["uid"], UID)
        self.assertEqual(lecturas[0]["categoria"], "A")
        self.assertIsNone(lecturas[0]["motivo"])
        self.assertIn("ts", lecturas[0])
        pa = self.sup.instantanea()["pieza_actual"]
        self.assertEqual(pa["nombre"], "Engrane 1")
        self.assertNotIn("tipo", pa)

    def test_pieza_limpia_pieza_actual(self):
        self.rx(f"LECTURA,{UID},A,OK")
        self.assertIsNotNone(self.sup.instantanea()["pieza_actual"])
        self.rx(f"PIEZA,1,{UID},A,OK,1200,0")
        self.assertIsNone(self.sup.instantanea()["pieza_actual"])

    def test_pieza_reenviada_tardia_no_limpia_pieza_actual(self):
        self.rx(f"LECTURA,{UID},A,OK")
        self.rx(f"PIEZA,1,{UID},A,OK,1200,1")
        self.assertIsNotNone(self.sup.instantanea()["pieza_actual"])

    def test_estado_reenviado_no_reinicia_estado_desde(self):
        self.rx("ESTADO,MARCHA")
        desde = self.sup.estado_desde
        self.sup.estado_desde = desde - 5000
        self.rx("ESTADO,MARCHA")
        self.assertEqual(self.sup.estado_desde, desde - 5000)
        self.rx("ESTADO,PAUSA")
        self.assertGreater(self.sup.estado_desde, desde - 5000)

    def test_pieza_de_otro_uid_no_limpia(self):
        self.rx(f"LECTURA,{UID},A,OK")
        self.rx("PIEZA,1,04B31FB26C8000,B,OK,1200,0")
        self.assertIsNotNone(self.sup.instantanea()["pieza_actual"])

    def test_estado_espera_limpia_pieza_actual(self):
        for estado in ("ESPERA", "PAUSA", "ERROR", "EMERGENCIA"):
            with self.subTest(estado=estado):
                self.rx(f"LECTURA,{UID},A,OK")
                self.assertIsNotNone(self.sup.instantanea()["pieza_actual"])
                self.rx(f"ESTADO,{estado}")
                self.assertIsNone(self.sup.instantanea()["pieza_actual"])

    def test_estado_en_marcha_conserva_pieza_actual(self):
        self.rx(f"LECTURA,{UID},A,OK")
        self.rx("ESTADO,MARCHA")
        self.assertIsNotNone(self.sup.instantanea()["pieza_actual"])

    def test_servidor_ahora_en_instantanea(self):
        from banda.db import ahora_ms
        ahora = self.sup.instantanea()["servidor_ahora"]
        self.assertLess(abs(ahora - ahora_ms()), 2000)

    def test_estado_desde_en_instantanea(self):
        self.assertIsNone(self.sup.instantanea()["estado_desde"])
        self.rx("ESTADO,MARCHA")
        d1 = self.sup.instantanea()["estado_desde"]
        self.assertIsNotNone(d1)
        ev = [e for e in self.vaciar_eventos() if e["tipo"] == "ESTADO"][0]
        self.assertEqual(set(ev), {"tipo", "estado", "desde", "ts"})
        self.assertEqual(ev["desde"], d1)
        import time
        time.sleep(0.01)
        self.rx("ESTADO,ESPERA")
        self.assertGreater(self.sup.instantanea()["estado_desde"], d1)

    def test_comando_restablecer(self):
        self.assertTrue(self.sup.comando({"cmd": "RESTABLECER"})[0])
        self.assertEqual(self.escrito[-1], protocolo.trama("RESTABLECER"))

    def test_instantanea_limita_piezas(self):
        for i in range(1, 61):
            self.rx(f"PIEZA,{i},{UID},A,OK,1000,0")
        piezas = self.sup.instantanea()["piezas"]
        self.assertEqual(len(piezas), 50)
        self.assertEqual(piezas[-1]["seq"], 60)


if __name__ == "__main__":
    unittest.main()
