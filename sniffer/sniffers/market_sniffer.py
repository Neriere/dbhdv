# -*- coding: utf-8 -*-
"""
sniffers/market_sniffer.py
Captura de precios y cotizaciones de mercadillo en tiempo real (Dofus Unity 3.8+).
"""
import os
import time
import json
import queue
import datetime
import threading
import urllib.request

from scapy.all import AsyncSniffer, TCP, Raw, IP

from core.config import (
    DEFAULT_API_URL,
    init_session_log,
    log_sniffer_event,
    load_keymap,
    save_keymap_entry,
)
from core.items_db import (
    load_items_dictionary,
    get_item_name,
)
from core.protobuf_decoder import (
    decode_varint,
    extract_type_tokens,
)
from sniffers.market_parser import (
    set_last_market_item_id,
    get_last_market_item_id,
    extract_market_universal,
    parse_market_message,
    calculate_quick_price,
)
from sniffers.quotation_decoder import (
    save_captured_quotation,
    _decode_quotation_payload,
    parse_quotation_request,
    parse_quotation_message,
)

LAST_MARKET_ITEM_ID = 0
ITEM_SALES_VOLUME = {}
QUOTATION_BUFFERS = {}
QUOTATION_LOCK = threading.Lock()


def process_packet(pkt):
    """
    Procesa un paquete de red para pruebas unitarias y motor de eventos.
    Soporta reensamblado de fragmentos TCP de cotizaciones.
    """
    try:
        if not (pkt.haslayer(TCP) and pkt.haslayer(Raw)):
            return
        raw_load = bytes(pkt[Raw].load)
        if len(raw_load) == 0:
            return

        if pkt[TCP].dport == 5555:
            if b"type.ankama.com/iqp" in raw_load:
                req_id = parse_quotation_request(raw_load)
                if req_id > 0:
                    set_last_market_item_id(req_id)
            return

        km = load_keymap()
        market_tok = km.get("price_list", "kjo")
        quote_tok = km.get("quotations", "ivo")
        if f"type.ankama.com/{market_tok}".encode("ascii") in raw_load:
            item_id, _, _ = parse_market_message(raw_load, market_tok)
            if item_id > 0:
                set_last_market_item_id(item_id)

        target_quote_hdr = f"type.ankama.com/{quote_tok}".encode("ascii") if quote_tok != "No calibrado" else None
        has_quote = (
            (target_quote_hdr and target_quote_hdr in raw_load)
            or b"type.ankama.com/ivo" in raw_load
            or b"type.ankama.com/ire" in raw_load
            or b"type.ankama.com/iuk" in raw_load
            or b"type.ankama.com/ive" in raw_load
        )
        conn_key = (pkt[IP].src, pkt[TCP].sport, pkt[IP].dst, pkt[TCP].dport) if pkt.haslayer(IP) else pkt[TCP].sport

        with QUOTATION_LOCK:
            in_buffer = conn_key in QUOTATION_BUFFERS

        if in_buffer or has_quote:
            now_t = time.time()
            with QUOTATION_LOCK:
                existing = QUOTATION_BUFFERS.get(conn_key)
                if existing and (now_t - existing.get("ts", 0)) > 4.0:
                    existing = None

                if existing:
                    buf = existing["buf"] + raw_load
                else:
                    found_hdr = _find_quote_header(raw_load, target_quote_hdr)
                    idx = raw_load.find(found_hdr) if found_hdr else -1
                    buf = raw_load[idx:] if idx != -1 else b""

                target_hdr = _find_quote_header(buf, target_quote_hdr)
                if buf and target_hdr:
                    idx = buf.find(target_hdr)
                    tok_end = idx + len(target_hdr)
                    off_12 = buf.find(bytes([0x12]), tok_end, min(len(buf), tok_end + 16))
                    off = (off_12 + 1) if off_12 != -1 else (tok_end + 1)
                    if len(buf) > off:
                        len2, r2_len = decode_varint(buf, off)
                        if r2_len > 0:
                            off += r2_len
                            total_needed = off + len2
                            if len(buf) >= total_needed:
                                quotation_payload = buf[idx:total_needed]
                                QUOTATION_BUFFERS.pop(conn_key, None)
                                q_id, s_data, _, _ = parse_quotation_message(quotation_payload)
                                target_id = q_id or get_last_market_item_id()
                                if target_id and s_data:
                                    ITEM_SALES_VOLUME[target_id] = s_data
                            elif len(buf) < 500000:
                                QUOTATION_BUFFERS[conn_key] = {"buf": buf, "ts": now_t}
                            else:
                                QUOTATION_BUFFERS.pop(conn_key, None)
                        else:
                            QUOTATION_BUFFERS[conn_key] = {"buf": buf, "ts": now_t}
                    else:
                        QUOTATION_BUFFERS[conn_key] = {"buf": buf, "ts": now_t}
                else:
                    QUOTATION_BUFFERS.pop(conn_key, None)
    except Exception:
        pass


def _find_quote_header(buf, target_quote_hdr=None):
    if target_quote_hdr and target_quote_hdr in buf:
        return target_quote_hdr
    for tok in (b"type.ankama.com/ivo", b"type.ankama.com/ire", b"type.ankama.com/iuk", b"type.ankama.com/ive"):
        if tok in buf:
            return tok
    return None


def _format_360d_line(s_data):
    s360 = s_data.get("sales360d", 0)
    p360 = s_data.get("price360d", 0)
    if not (s360 > 0 or p360 > 0):
        return ""
    days = s_data.get("quotation360dDaysObserved", 0)
    note = " [madurez baja]" if s_data.get("is360dLowConfidence", True) else ""
    return f"       • 360d: {s360:,} ventas ({p360:,} K) | {days} dias observados{note}"


def run_sniffer_market():
    km = load_keymap()
    market_token = km.get("price_list", "kjo")
    quotation_token = km.get("quotations", "No calibrado")
    server_slug = os.environ.get("DOFUS_SERVER", "draconiros").strip().lower()

    print("\n" + "=" * 70)
    print("  [SNIFFER DUAL] MERCADILLO Y COTIZACIONES EN VIVO")
    print("=" * 70)
    print(f"  • Token Mercadillo  : '{market_token}' -> Envio directo a DBHDV")
    print(f"  • Token Cotizaciones: '{quotation_token}' (Auto-deteccion activa) -> Envio a DBHDV")
    print(f"  • Servidor Activo   : {server_slug.capitalize()} (Puerto: 5555)")
    print("  Instrucciones:")
    print("  1. Abre el Mercadillo en Dofus Unity y busca objetos en la pestana 'COMPRAR'.")
    print("  2. Abre el grafico de cotizaciones para capturar tendencias (24h, 7d, 30d, 360d).")
    print("  3. Presiona CTRL+C para volver al menu principal en cualquier momento.")
    print("-" * 70)

    init_session_log("MERCADILLO_DUAL")
    load_items_dictionary()

    session_market_updates = 0
    session_quotations_count = 0
    market_sent_count = 0
    market_queue = queue.Queue()

    def http_market_worker():
        nonlocal market_sent_count
        while True:
            item_payload = market_queue.get()
            if item_payload is None:
                break
            try:
                url = f"{DEFAULT_API_URL}/api/market/update"
                body_bytes = json.dumps(item_payload).encode("utf-8")
                req = urllib.request.Request(
                    url,
                    data=body_bytes,
                    headers={"Content-Type": "application/json", "User-Agent": "DBHDV-UnifiedSniffer/1.0"},
                )
                with urllib.request.urlopen(req, timeout=10.0) as resp:
                    if resp.status == 200:
                        market_sent_count += 1
                    else:
                        log_sniffer_event("ERROR_HTTP_MARKET", f"API retorno status {resp.status}")
            except Exception as e:
                log_sniffer_event("ERROR_HTTP_MARKET", f"Fallo al enviar mercadillo a la API: {e}")
            finally:
                market_queue.task_done()

    worker_thread = threading.Thread(target=http_market_worker, daemon=True)
    worker_thread.start()

    def on_packet(packet):
        nonlocal session_market_updates, session_quotations_count, quotation_token
        if not packet.haslayer(TCP) or not packet.haslayer(Raw):
            return

        payload = bytes(packet[Raw].load)
        if len(payload) < 4:
            return

        if packet[TCP].dport == 5555:
            if b"type.ankama.com/iqp" in payload:
                req_id = parse_quotation_request(payload)
                if req_id > 0:
                    set_last_market_item_id(req_id)
                    log_sniffer_event("COTIZACION_PETICION", f"Peticion cliente de cotizacion para {get_item_name(req_id)} (#{req_id})", payload=payload)
            return

        if packet[TCP].sport != 5555:
            return

        now_str = datetime.datetime.now().strftime("%H:%M:%S")

        item_id, ladders, offer_prices = parse_market_message(payload, market_token)
        if item_id > 0 and (ladders or offer_prices):
            item_name = get_item_name(item_id)
            payload_dict = {"item_id": item_id, "server": server_slug}
            if ladders:
                ladder_vals = ladders[0][1][:4]
                lad_dict = {str(10 ** i): p for i, p in enumerate(ladder_vals) if p > 0}
                payload_dict["ladders"] = lad_dict
                payload_dict["prices"] = lad_dict
                payload_dict["precios"] = lad_dict
                lad_str = " | ".join(f"x{k}: {v:,} K" for k, v in lad_dict.items())
                print(f"  [{now_str}] [ITEM] {item_name} (#{item_id}) -> {lad_str}")
                log_sniffer_event("MERCADILLO", f"{item_name} (#{item_id}) -> {lad_str}", payload=payload)
            elif offer_prices:
                top_5 = sorted(offer_prices)[:5]
                payload_dict["prices"] = top_5
                lad_str = ", ".join(f"{p:,} K" for p in top_5[:3])
                print(f"  [{now_str}] [EQUIPO] {item_name} (#{item_id}) [Equipamiento] -> Minimos: {lad_str}")
                log_sniffer_event("MERCADILLO_EQUIPO", f"{item_name} (#{item_id}) -> Minimos: {lad_str}", payload=payload)

            market_queue.put(payload_dict)
            session_market_updates += 1

        target_quote_hdr = f"type.ankama.com/{quotation_token}".encode("ascii") if quotation_token != "No calibrado" else None
        has_quotation = bool(_find_quote_header(payload, target_quote_hdr))
        if not has_quotation and len(payload) > 80 and b"type.ankama.com/" in payload:
            for tok, _ in extract_type_tokens(payload):
                if tok != market_token and tok not in (km.get("inventory"), km.get("storage")):
                    has_quotation = True
                    break

        conn_key = (packet[IP].src, packet[TCP].sport, packet[IP].dst, packet[TCP].dport) if packet.haslayer(IP) else packet[TCP].sport
        with QUOTATION_LOCK:
            in_quote_buf = conn_key in QUOTATION_BUFFERS

        if in_quote_buf or has_quotation:
            quote_complete_payload = None
            now = time.time()
            with QUOTATION_LOCK:
                existing = QUOTATION_BUFFERS.get(conn_key)
                if existing and (now - existing.get("ts", 0)) > 4.0:
                    existing = None

                if existing:
                    buf = existing["buf"] + payload
                else:
                    found_hdr = _find_quote_header(payload, target_quote_hdr)
                    if not found_hdr:
                        for tok, _ in extract_type_tokens(payload):
                            if tok != market_token and tok not in (km.get("inventory"), km.get("storage")):
                                found_hdr = f"type.ankama.com/{tok}".encode("ascii")
                                break
                    idx = payload.find(found_hdr) if found_hdr else -1
                    buf = payload[idx:] if idx != -1 else b""

                found_hdr = _find_quote_header(buf, target_quote_hdr)
                if not found_hdr:
                    for tok, _ in extract_type_tokens(buf):
                        if tok != market_token and tok not in (km.get("inventory"), km.get("storage")):
                            found_hdr = f"type.ankama.com/{tok}".encode("ascii")
                            break

                if buf and found_hdr:
                    idx = buf.find(found_hdr)
                    tok_end = idx + len(found_hdr)
                    off_12 = buf.find(bytes([0x12]), tok_end, min(len(buf), tok_end + 16))
                    off = (off_12 + 1) if off_12 != -1 else (tok_end + 1)
                    if len(buf) > off:
                        len2, r2_len = decode_varint(buf, off)
                        if r2_len > 0:
                            off += r2_len
                            total_needed = off + len2
                            if len(buf) >= total_needed:
                                quote_complete_payload = buf[idx:total_needed]
                                QUOTATION_BUFFERS.pop(conn_key, None)
                            elif len(buf) < 500000:
                                QUOTATION_BUFFERS[conn_key] = {"buf": buf, "ts": now}
                            else:
                                QUOTATION_BUFFERS.pop(conn_key, None)
                        else:
                            quote_complete_payload = buf[idx:]
                            QUOTATION_BUFFERS.pop(conn_key, None)
                    else:
                        QUOTATION_BUFFERS[conn_key] = {"buf": buf, "ts": now}
                else:
                    QUOTATION_BUFFERS.pop(conn_key, None)

            if quote_complete_payload:
                q_id, s_data, _, decoded_tok = parse_quotation_message(quote_complete_payload, quotation_token=quotation_token)
                target_id = q_id or get_last_market_item_id()
                if target_id > 0 and s_data:
                    if quotation_token == "No calibrado" and decoded_tok:
                        quotation_token = decoded_tok
                        save_keymap_entry("quotations", decoded_tok)
                        print(f"  [Auto-Calibracion] Token de cotizaciones guardado: '{decoded_tok}'")
                    target_name = get_item_name(target_id)
                    s24, p24 = s_data.get("sales24h", 0), s_data.get("price24h", 0)
                    s7, p7 = s_data.get("sales7d", 0), s_data.get("price7d", 0)
                    s30, p30 = s_data.get("sales30d", 0), s_data.get("price30d", 0)
                    sug_p = s_data.get("suggestedPrice", 0)
                    print(f"\n  [{now_str}] [COTIZACION] {target_name} (#{target_id})")
                    print(f"       • 24h: {s24:,} ventas ({p24:,} K) | 7d: {s7:,} ventas ({p7:,} K) | 30d: {s30:,} ventas ({p30:,} K)")
                    line_360 = _format_360d_line(s_data)
                    if line_360:
                        print(line_360)
                    print(f"       • Sugerido : {sug_p:,} K\n")
                    log_sniffer_event("COTIZACION", f"{target_name} (#{target_id}) -> 24h:{s24}v | 7d:{s7}v | 30d:{s30}v | Sug:{sug_p}K", payload=quote_complete_payload)

                    market_queue.put({"server": server_slug, "salesVolume": {str(target_id): s_data}})
                    save_captured_quotation(target_id, target_name, s_data)
                    session_quotations_count += 1

    sniffer = AsyncSniffer(filter="tcp port 5555", prn=on_packet, store=False)
    sniffer.start()

    try:
        while True:
            time.sleep(0.5)
    except KeyboardInterrupt:
        print("\n\n" + "=" * 70)
        print("  RESUMEN DE SESION DE MERCADILLO FINALIZADA")
        print("=" * 70)
        print(f"  • Precios capturados en vivo : {session_market_updates} ({market_sent_count} sincronizados con DBHDV)")
        print(f"  • Cotizaciones capturadas    : {session_quotations_count} (guardadas en data/cotizaciones_capturadas.json)")
        print("=" * 70)
    finally:
        if sniffer.running:
            sniffer.stop()
        market_queue.put(None)
