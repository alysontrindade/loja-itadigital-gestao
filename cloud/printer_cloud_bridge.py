"""
Ponte Opcional em Nuvem (MQTT + REST) para Bambu Lab A1 & Anycubic Kobra S1.

Permite acompanhar andamento em tempo real (% exato, camada atual/total, temperaturas)
100% pela nuvem (ex.: Render, Railway ou Cloud Run), sem precisar de computador ligado
na loja. Envia leituras a cada 30s para o Google Apps Script (`update_printer_telemetry`)
e também expõe `GET /api/printers/live` (CORS liberado).

Variáveis de ambiente suportadas:
- BAMBU_ACCESS_TOKEN : Token JWT da conta Bambu Lab (api.bambulab.com)
- BAMBU_UID          : UID numérico/string retornado por /v1/design-user-service/my/preference
- BAMBU_SERIAL       : Serial opcional da Bambu Lab A1 (se omitido, descobre via /user/bind)
- BAMBU_REGION       : "us" (padrão) ou "cn"
- ANYCUBIC_WEB_TOKEN : Token XX-Token da nuvem Anycubic (cloud-universe.anycubic.com)
- SHEETS_API_URL     : URL /exec do Web App do Google Apps Script
- STORE_PIN          : PIN configurado no Google Apps Script
- POLL_INTERVAL_SEC  : Intervalo de envio em segundos (padrão: 30)
- PORT               : Porta HTTP do servidor (padrão: 8787)
"""

from __future__ import annotations

from datetime import datetime, timezone
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import ssl
import threading
import time
from typing import Any
import uuid

import requests

try:
    import paho.mqtt.client as mqtt  # type: ignore
except ImportError:  # Permite importar e testar parsers mesmo sem paho-mqtt instalado
    mqtt = None  # type: ignore


STATE_LOCK = threading.Lock()
PRINTER_STATES: dict[str, dict[str, Any]] = {}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def normalize_status_label(raw_status: Any, online: bool) -> str:
    s = str(raw_status or "").upper().strip()
    if not online and not s:
        return "Offline"
    if s in ("RUNNING", "PRINTING", "BUSY", "1", "PRINT"):
        return "Imprimindo"
    if s in ("PAUSE", "PAUSED", "2"):
        return "Pausada"
    if s in ("FINISH", "FINISHED", "COMPLETED"):
        return "Concluída"
    if s in ("FAILED", "ERROR", "ABNORMAL"):
        return "Falhou"
    if s in ("IDLE", "FREE", "STANDBY", "READY", "ONLINE") or online:
        return "Livre / Online"
    return "Offline"


def parse_bambu_mqtt_payload(dev_id: str, printer_name: str, model_name: str, payload: dict[str, Any]) -> dict[str, Any] | None:
    """Converte o JSON `print` recebido no tópico device/{dev_id}/report."""
    p = payload.get("print")
    if not isinstance(p, dict):
        return None
    gcode_state = str(p.get("gcode_state") or "")
    pct = p.get("mc_percent")
    rem = p.get("mc_remaining_time")
    cur_layer = p.get("layer_num")
    tot_layers = p.get("total_layer_num")
    nozzle = p.get("nozzle_temper")
    bed = p.get("bed_temper")
    job_name = str(p.get("subtask_name") or p.get("gcode_file") or "").strip()

    return {
        "id": f"bambu:{dev_id}",
        "brand": "Bambu Lab",
        "name": printer_name or "Bambu Lab A1",
        "model": model_name or "Bambu Lab A1",
        "online": True,
        "status": normalize_status_label(gcode_state, True),
        "progress_pct": int(round(float(pct))) if pct is not None else None,
        "remaining_min": int(round(float(rem))) if rem is not None else None,
        "current_layer": int(cur_layer) if cur_layer is not None else None,
        "total_layers": int(tot_layers) if tot_layers is not None else None,
        "nozzle_temp": round(float(nozzle), 1) if nozzle is not None else None,
        "bed_temp": round(float(bed), 1) if bed is not None else None,
        "job_name": job_name,
        "source": "bambu_cloud_mqtt",
        "updated_at": now_iso(),
    }


def parse_anycubic_device(p: dict[str, Any]) -> dict[str, Any]:
    """Converte um item da API cloud-universe.anycubic.com para o formato do Hub."""
    dev_id = str(p.get("id") or p.get("printerId") or p.get("device_id") or p.get("key") or p.get("name") or "kobra")
    online = (
        str(p.get("device_status") or "") == "1"
        or str(p.get("status") or "") == "1"
        or str(p.get("online") or "") == "1"
        or bool(p.get("online"))
        or str(p.get("status") or "").lower() == "online"
        or bool(p.get("is_printing"))
    )
    is_printing = str(p.get("is_printing") or "") == "1" or str(p.get("print_status") or p.get("state") or "").lower() == "printing"
    task = p.get("task") or p.get("current_task") or p.get("print_info") or {}
    prog_raw = p.get("progress") if p.get("progress") is not None else task.get("progress")
    rem_raw = p.get("remain_time") if p.get("remain_time") is not None else task.get("remain_time")
    curr_layer = p.get("curr_layer") if p.get("curr_layer") is not None else task.get("curr_layer")
    total_layers = p.get("total_layers") if p.get("total_layers") is not None else task.get("total_layers")
    noz = p.get("curr_hotend_temp") if p.get("curr_hotend_temp") is not None else p.get("nozzle_temp")
    bed = p.get("curr_hotbed_temp") if p.get("curr_hotbed_temp") is not None else p.get("bed_temp")
    job_name = str(p.get("gcode_name") or p.get("filename") or task.get("gcode_name") or task.get("filename") or "").strip()

    raw_state = "PRINTING" if is_printing else (p.get("print_status") or p.get("state") or ("ONLINE" if online else "OFFLINE"))
    return {
        "id": f"anycubic:{dev_id}",
        "brand": "Anycubic",
        "name": str(p.get("name") or p.get("printerName") or p.get("machine_name") or "Anycubic Kobra S1"),
        "model": str(p.get("deviceModel") or p.get("machine_type") or p.get("model") or "Kobra S1"),
        "online": bool(online),
        "status": normalize_status_label(raw_state, bool(online)),
        "progress_pct": int(round(float(prog_raw))) if prog_raw not in (None, "") else None,
        "remaining_min": int(round(float(rem_raw))) if rem_raw not in (None, "") else None,
        "current_layer": int(curr_layer) if curr_layer not in (None, "") else None,
        "total_layers": int(total_layers) if total_layers not in (None, "") else None,
        "nozzle_temp": round(float(noz), 1) if noz not in (None, "") else None,
        "bed_temp": round(float(bed), 1) if bed not in (None, "") else None,
        "job_name": job_name,
        "source": "anycubic_cloud_bridge",
        "updated_at": now_iso(),
    }


def _update_state(record: dict[str, Any]) -> None:
    if not record or not record.get("id"):
        return
    with STATE_LOCK:
        prev = PRINTER_STATES.get(record["id"], {})
        merged = {**prev, **{k: v for k, v in record.items() if v is not None or k not in prev}}
        PRINTER_STATES[record["id"]] = merged


def fetch_bambu_devices(token: str) -> list[dict[str, Any]]:
    headers = {"Authorization": f"Bearer {token}", "User-Agent": "bambu_network_agent/01.09.05.01"}
    r = requests.get("https://api.bambulab.com/v1/iot-service/api/user/bind", headers=headers, timeout=15)
    r.raise_for_status()
    return r.json().get("devices") or []


def fetch_bambu_uid(token: str) -> str:
    headers = {"Authorization": f"Bearer {token}", "User-Agent": "bambu_network_agent/01.09.05.01"}
    r = requests.get("https://api.bambulab.com/v1/design-user-service/my/preference", headers=headers, timeout=15)
    r.raise_for_status()
    return str(r.json().get("uid") or "")


def start_bambu_mqtt_loop() -> None:
    token = os.getenv("BAMBU_ACCESS_TOKEN", "").strip()
    if not token or mqtt is None:
        return
    uid = os.getenv("BAMBU_UID", "").strip() or fetch_bambu_uid(token)
    if not uid:
        print("[Bambu MQTT] UID não encontrado; seguindo sem MQTT.")
        return

    devices = fetch_bambu_devices(token)
    serial_override = os.getenv("BAMBU_SERIAL", "").strip()
    targets: dict[str, tuple[str, str]] = {}
    for d in devices:
        dev_id = str(d.get("dev_id") or "")
        if dev_id:
            targets[dev_id] = (str(d.get("name") or "Bambu Lab A1"), str(d.get("dev_product_name") or d.get("dev_model_name") or "Bambu Lab A1"))
    if serial_override and serial_override not in targets:
        targets[serial_override] = ("Bambu Lab A1", "Bambu Lab A1")
    if not targets:
        print("[Bambu MQTT] Nenhuma impressora vinculada à conta.")
        return

    region = os.getenv("BAMBU_REGION", "us").strip().lower()
    broker = "cn.mqtt.bambulab.com" if region == "cn" else "us.mqtt.bambulab.com"

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=f"itadigital_{uid}_{int(time.time())}")
    client.username_pw_set(f"u_{uid}", token)
    client.tls_set(cert_reqs=ssl.CERT_REQUIRED)

    def on_connect(cli, userdata, flags, reason_code, properties=None):
        print(f"[Bambu MQTT] Conectado ({reason_code}) ao broker {broker}")
        for dev_id in targets:
            cli.subscribe(f"device/{dev_id}/report")
            cli.publish(f"device/{dev_id}/request", json.dumps({"pushing": {"sequence_id": "0", "command": "pushall"}}))

    def on_message(cli, userdata, msg):
        try:
            parts = msg.topic.split("/")
            dev_id = parts[1] if len(parts) >= 2 else ""
            data = json.loads(msg.payload.decode("utf-8", errors="replace"))
            name, model = targets.get(dev_id, ("Bambu Lab A1", "Bambu Lab A1"))
            parsed = parse_bambu_mqtt_payload(dev_id, name, model, data)
            if parsed:
                _update_state(parsed)
        except Exception as exc:
            print(f"[Bambu MQTT] Erro ao processar mensagem: {exc}")

    client.on_connect = on_connect
    client.on_message = on_message
    client.connect_async(broker, 8883, keepalive=60)
    client.loop_start()


def build_anycubic_headers(token: str) -> dict[str, str]:
    app_id = "f9b3528877c94d5c9c5af32245db46ef"
    app_secret = "0cf75926606049a3937f56b0373b99fb"
    app_version = "1.0.0"
    nonce = uuid.uuid4().hex[:16]
    ts = str(int(time.time() * 1000))
    sig = hashlib.md5(f"{app_id}{ts}{app_version}{app_secret}{nonce}{app_id}".encode("utf-8")).hexdigest()
    return {
        "Xx-Device-Type": "web",
        "Xx-Is-Cn": "1",
        "Xx-Nonce": nonce,
        "Xx-Signature": sig,
        "Xx-Timestamp": ts,
        "Xx-Version": app_version,
        "XX-Token": token,
        "XX-LANGUAGE": "US",
        "Content-Type": "application/json",
    }


def poll_loop() -> None:
    anycubic_token = os.getenv("ANYCUBIC_WEB_TOKEN", "").strip()
    sheets_url = os.getenv("SHEETS_API_URL", "").strip()
    store_pin = os.getenv("STORE_PIN", "").strip()
    interval = max(15, int(os.getenv("POLL_INTERVAL_SEC", "30")))

    while True:
        if anycubic_token:
            headers = build_anycubic_headers(anycubic_token)
            for url in (
                "https://cloud-universe.anycubic.com/p/p/workbench/api/work/printer/getPrinters",
                "https://cloud-universe.anycubic.com/p/p/workbench/api/work/printer/printersStatus",
            ):
                try:
                    resp = requests.get(url, headers=headers, timeout=15)
                    if resp.ok:
                        data = resp.json().get("data")
                        items = data if isinstance(data, list) else (
                            (data.get("rows") or data.get("list") or data.get("printers") or data.get("records") or [])
                            if isinstance(data, dict) else []
                        )
                        if items:
                            for raw_p in items:
                                _update_state(parse_anycubic_device(raw_p))
                            break
                except Exception as exc:
                    print(f"[Anycubic Cloud] Falha: {exc}")

        if sheets_url:
            with STATE_LOCK:
                snapshot = list(PRINTER_STATES.values())
            if snapshot:
                try:
                    requests.post(
                        sheets_url,
                        json={
                            "action": "update_printer_telemetry",
                            "pin": store_pin,
                            "printers": snapshot,
                            "source": "cloud_mqtt_bridge",
                        },
                        timeout=15,
                    )
                except Exception as exc:
                    print(f"[Sheets Push] Falha ao enviar telemetria: {exc}")

        time.sleep(interval)


class BridgeHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, body: dict[str, Any]) -> None:
        raw = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_OPTIONS(self):
        self._send_json(200, {"ok": True})

    def do_GET(self):
        if self.path.startswith("/health"):
            self._send_json(200, {"ok": True, "service": "printer_cloud_bridge", "updated_at": now_iso()})
            return
        if self.path.startswith("/api/printers/live"):
            with STATE_LOCK:
                printers = list(PRINTER_STATES.values())
            self._send_json(200, {"ok": True, "printers": printers, "updated_at": now_iso()})
            return
        self._send_json(404, {"ok": False, "error": "Rota não encontrada"})

    def log_message(self, format: str, *args: Any) -> None:
        return


def main() -> None:
    start_bambu_mqtt_loop()
    threading.Thread(target=poll_loop, daemon=True).start()
    port = int(os.getenv("PORT", "8787"))
    server = ThreadingHTTPServer(("0.0.0.0", port), BridgeHandler)
    print(f"Ponte Cloud Impressoras 3D rodando na porta {port}")
    server.serve_forever()


if __name__ == "__main__":
    main()
