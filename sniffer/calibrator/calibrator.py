# -*- coding: utf-8 -*-
"""
calibrator/calibrator.py
Auto-descubrimiento y calibración de tokens de mercadillo y cotizaciones (Dofus Unity 3.8+).
"""
import sys
import time
import threading

from scapy.all import AsyncSniffer, TCP, Raw

from core.config import (
    init_session_log,
    log_diagnostic,
    load_keymap,
    save_keymap_entry,
)
from core.items_db import (
    load_items_dictionary,
    get_item_name,
    is_valid_market_item,
    is_valid_market_ladder,
)
from core.protobuf_decoder import (
    decode_varint,
    extract_type_tokens,
)
from calibrator.cloud_sync import (
    share_token_to_cloud,
)
from sniffers.market_parser import (
    extract_market_universal,
    parse_market_message,
    set_last_market_item_id,
    get_last_market_item_id,
)
from sniffers.quotation_decoder import (
    save_captured_quotation,
    parse_quotation_request,
    parse_quotation_message,
)
from calibrator.calibrator_storage import (
    run_calibrator_storage,
)


def run_calibrator_market():
    print("\n" + "=" * 70)
    print("  [CALIBRACION] TOKEN DE MERCADILLO (price_list) - DOFUS 3.8+")
    print("=" * 70)
    print("  Instrucciones:")
    print("  1. Abre el Mercadillo de Recursos (o cualquier HDV) en Dofus Unity.")
    print("  2. Haz clic en cualquier objeto con precio (ej. Magnesita, Trigo, Madera).")
    print("  3. El calibrador capturara la rafaga de red, detectara los tokens")
    print("     enviados por el juego y los ira probando uno a uno en vivo.")
    print("  4. Si presionas 'n', se descartara el token y seguira escuchando.")
    print("  5. Presiona 'q' o CTRL+C para volver al menu principal.")
    print("-" * 70)

    init_session_log("CALIBRADOR_MERCADILLO")
    load_items_dictionary()
    km = load_keymap()
    known_ignored = {
        km.get("inventory", "iuf"),
        km.get("storage", "iuf"),
    }
    step_rejected = set()

    burst_stream = bytearray()
    burst_active = False
    last_pkt_time = 0.0
    packet_count = 0
    feedback_time = 0.0
    detected_tokens = []
    burst_lock = threading.Lock()

    def on_packet(packet):
        nonlocal burst_active, last_pkt_time, packet_count, detected_tokens
        if not packet.haslayer(TCP) or not packet.haslayer(Raw):
            return
        if packet[TCP].sport != 5555:
            return

        payload = bytes(packet[Raw].load)
        if len(payload) < 8:
            return

        now = time.time()
        tokens = extract_type_tokens(payload)
        if tokens:
            tok_names = [t[0] for t in tokens]
            log_diagnostic(
                f"[CALIBRACION_HDV] Paquete {len(payload)}B sport={packet[TCP].sport} -> Tokens: {tok_names}",
                payload_sample=payload[:32].hex(),
            )

        new_tokens = [tok for tok, _ in tokens if tok not in known_ignored and tok not in step_rejected]

        with burst_lock:
            burst_stream.extend(payload)
            packet_count += 1
            last_pkt_time = now
            burst_active = True
            for tok in new_tokens:
                if tok not in detected_tokens:
                    detected_tokens.append(tok)

    sniffer = AsyncSniffer(filter="tcp port 5555", prn=on_packet, store=False)
    sniffer.start()

    print("[RED] Escuchando trafico TCP (puerto 5555). Haz clic en un objeto del mercadillo...\n")

    try:
        while True:
            time.sleep(0.08)
            now = time.time()

            if burst_active:
                if now - feedback_time > 0.2:
                    tok_str = ", ".join(detected_tokens) if detected_tokens else "analizando..."
                    sys.stdout.write(
                        f"\r  [Capturando rafaga] {len(burst_stream):,} bytes ({packet_count} paquetes) | "
                        f"Tokens detectados: {tok_str}   "
                    )
                    sys.stdout.flush()
                    feedback_time = now

                if now - last_pkt_time >= 0.7 and len(burst_stream) >= 60:
                    with burst_lock:
                        raw_data = bytes(burst_stream)
                        burst_stream.clear()
                        burst_active = False
                        packet_count = 0
                        tokens_to_evaluate = list(detected_tokens)
                        detected_tokens.clear()

                    all_found_tokens = [tok for tok, _ in extract_type_tokens(raw_data)]
                    candidate_tokens = []
                    for t in (tokens_to_evaluate + all_found_tokens):
                        if t not in candidate_tokens and t not in known_ignored and t not in step_rejected:
                            candidate_tokens.append(t)

                    if not candidate_tokens:
                        for t in all_found_tokens:
                            if t not in candidate_tokens and t not in step_rejected:
                                candidate_tokens.append(t)

                    if candidate_tokens:
                        log_diagnostic(f"[CALIBRACION_HDV] Rafaga capturada: {len(raw_data)} bytes. Candidatos: {candidate_tokens}")

                    for cand in candidate_tokens:
                        item_id, ladders, offer_prices = parse_market_message(raw_data, cand)

                        if item_id == 0 or (not ladders and not offer_prices):
                            t_bytes = f"type.ankama.com/{cand}".encode("ascii")
                            pos = raw_data.find(t_bytes)
                            if pos != -1:
                                sub = raw_data[pos + len(t_bytes):]
                                item_id, ladders, offer_prices = extract_market_universal(sub)

                        valid_item = is_valid_market_item(item_id)
                        valid_ladder = is_valid_market_ladder(ladders)
                        valid_offers = bool(offer_prices)

                        if not valid_item or (not valid_ladder and not valid_offers):
                            log_diagnostic(f"[CALIBRACION_HDV] Token '{cand}' ignorado (item_id={item_id}, ladders={ladders}, offers={offer_prices})")
                            step_rejected.add(cand)
                            continue

                        item_name = get_item_name(item_id)
                        log_diagnostic(f"[CALIBRACION_HDV] CANDIDATO VALIDO ENCONTRADO: '{cand}' -> {item_name} (#{item_id})")
                        print("\n" + "=" * 70)
                        print(f"  [CANDIDATO] TOKEN DETECTADO: '{cand}'")
                        print("=" * 70)
                        print(f"  Objeto detectado : {item_name} (ID: {item_id})")
                        if ladders:
                            lad_str = " | ".join(f"x{10 ** i}: {p:,} K" for i, p in enumerate(ladders[0][1]) if p > 0)
                            print(f"  Precios de escala: {lad_str}")
                        elif offer_prices:
                            top_few = [f"{p:,} K" for p in offer_prices[:4]]
                            print(f"  Precios unitarios: {' | '.join(top_few)}")

                        print("-" * 70)
                        print("Coincide este objeto y sus precios con lo que ves en pantalla?")
                        print("Opciones: [s] Confirmar y guardar  |  [n] Probar siguiente token  |  [q] Cancelar")
                        try:
                            ans = input("Selecciona [s / n / q]: ").strip().lower()
                        except (KeyboardInterrupt, EOFError):
                            ans = "q"

                        if ans in ("s", "si", "y", "yes"):
                            save_keymap_entry("price_list", cand)
                            print(f"\n[OK] Token de mercadillo ('{cand}') guardado en config/keymap.json.")
                            log_diagnostic(f"[CALIBRACION_HDV] TOKEN GUARDADO: '{cand}' para price_list")
                            share_token_to_cloud("price_list", cand)
                            input("\nPresiona Enter para continuar...")
                            return
                        elif ans in ("q", "quit", "cancelar", "exit"):
                            print("\n[Calibracion cancelada]")
                            return
                        else:
                            step_rejected.add(cand)
                            log_diagnostic(f"[CALIBRACION_HDV] Usuario descarto token '{cand}'.")
                            print(f"\n[DESCARTADO] Token '{cand}' descartado.")
                            print("[INFO] Continuando calibracion en vivo...")

                    print("\n[ESPERA] Haz clic en otro objeto del mercadillo para probar nuevos tokens...")

    except KeyboardInterrupt:
        print("\n[Calibracion cancelada por el usuario]")
    finally:
        if sniffer.running:
            sniffer.stop()


def run_calibrator_quotations():
    print("\n" + "=" * 70)
    print("  [CALIBRACION] TOKEN DE COTIZACIONES DE MERCADO (TENDENCIAS Y VOLUMENES)")
    print("=" * 70)
    print("  Instrucciones:")
    print("  1. Abre el Mercadillo en Dofus Unity 3.8+.")
    print("  2. Busca cualquier objeto y abre el grafico de cotizaciones.")
    print("  3. El calibrador capturara la rafaga TCP y buscara las series temporales")
    print("     (ventas y precios de 24h, 7d, 30d y 360d).")
    print("  4. Si presionas 'n', se descartara el token y seguira escuchando.")
    print("  5. Presiona 'q' o CTRL+C para volver al menu principal.")
    print("-" * 70)

    set_last_market_item_id(0)
    init_session_log("CALIBRADOR_COTIZACIONES")
    load_items_dictionary()
    km = load_keymap()
    known_ignored = {
        km.get("price_list", "kjo"),
        km.get("inventory", "iuf"),
        km.get("storage", "iuf"),
    }
    step_rejected = set()

    burst_stream = bytearray()
    burst_active = False
    last_pkt_time = 0.0
    packet_count = 0
    feedback_time = 0.0
    detected_tokens = []
    burst_lock = threading.Lock()
    expected_total_len = 0

    def on_packet(packet):
        nonlocal burst_active, last_pkt_time, packet_count, detected_tokens, expected_total_len
        if not packet.haslayer(TCP) or not packet.haslayer(Raw):
            return

        sport = packet[TCP].sport
        dport = packet[TCP].dport
        payload = bytes(packet[Raw].load)
        if len(payload) < 4:
            return

        now = time.time()

        if dport == 5555:
            if b"type.ankama.com/iqp" in payload:
                req_id = parse_quotation_request(payload)
                if req_id > 0:
                    set_last_market_item_id(req_id)
                    log_diagnostic(f"[CALIBRACION_COTIZACIONES] Peticion cliente 'iqp' para item #{req_id} ({get_item_name(req_id)})")
            else:
                off_req = 0
                while off_req < min(len(payload), 40):
                    v_req, r_req = decode_varint(payload, off_req)
                    if r_req == 0:
                        off_req += 1
                        continue
                    off_req += r_req
                    if is_valid_market_item(v_req):
                        set_last_market_item_id(v_req)
                        break
            return

        if sport != 5555:
            return

        if b"type.ankama.com/" in payload:
            for tok, _ in extract_type_tokens(payload):
                if tok == km.get("price_list", "kjo") or tok in ("kjo", "jzs", "jzn"):
                    p_id, _, _ = parse_market_message(payload, market_token=tok)
                    if p_id and is_valid_market_item(p_id):
                        set_last_market_item_id(p_id)

        tokens = extract_type_tokens(payload)
        if tokens:
            tok_names = [t[0] for t in tokens]
            log_diagnostic(
                f"[CALIBRACION_COTIZACIONES] Paquete {len(payload)}B sport={sport} -> Tokens: {tok_names}",
                payload_sample=payload[:32].hex(),
            )

        new_tokens = [tok for tok, _ in tokens if tok not in known_ignored and tok not in step_rejected]

        with burst_lock:
            burst_stream.extend(payload)
            packet_count += 1
            last_pkt_time = now
            burst_active = True
            for tok in new_tokens:
                if tok not in detected_tokens:
                    detected_tokens.append(tok)

            for tok_candidate in new_tokens:
                target_hdr = f"type.ankama.com/{tok_candidate}".encode("ascii")
                idx_h = burst_stream.find(target_hdr)
                if idx_h != -1:
                    tok_end = idx_h + len(target_hdr)
                    off_12 = burst_stream.find(bytes([0x12]), tok_end, min(len(burst_stream), tok_end + 16))
                    if off_12 != -1:
                        off_l = off_12 + 1
                        l2, rl2 = decode_varint(burst_stream, off_l)
                        if rl2 > 0:
                            expected_total_len = off_l + rl2 + l2
                            break

    sniffer = AsyncSniffer(filter="tcp port 5555", prn=on_packet, store=False)
    sniffer.start()

    print("[RED] Escuchando trafico TCP (puerto 5555).")
    print("[INFO] Primero haz clic en el objeto en el mercadillo y luego abre su grafico...\n")

    try:
        while True:
            time.sleep(0.04)
            now = time.time()

            if burst_active:
                if now - feedback_time > 0.15:
                    tok_str = ", ".join(detected_tokens) if detected_tokens else "analizando..."
                    sys.stdout.write(
                        f"\r  [Capturando rafaga] {len(burst_stream):,} bytes ({packet_count} paquetes) | "
                        f"Tokens detectados: {tok_str}   "
                    )
                    sys.stdout.flush()
                    feedback_time = now

                is_reassembled = expected_total_len > 0 and len(burst_stream) >= expected_total_len
                silence_timeout = now - last_pkt_time >= 0.35 and len(burst_stream) >= 150
                if is_reassembled or silence_timeout:
                    with burst_lock:
                        raw_data = bytes(burst_stream)
                        burst_stream.clear()
                        burst_active = False
                        packet_count = 0
                        expected_total_len = 0
                        tokens_to_evaluate = list(detected_tokens)
                        detected_tokens.clear()

                    all_found_tokens = [tok for tok, _ in extract_type_tokens(raw_data)]
                    candidate_tokens = []
                    for t in (tokens_to_evaluate + all_found_tokens):
                        if t not in candidate_tokens and t not in known_ignored and t not in step_rejected:
                            candidate_tokens.append(t)

                    candidate_tokens.sort(
                        key=lambda tok: 0 if f"type.ankama.com/{tok}".encode("ascii") in raw_data and len(raw_data) >= 300 else 1
                    )

                    for cand in candidate_tokens:
                        q_id, s_data, _raw_entries, _decoded_tok = parse_quotation_message(raw_data, quotation_token=cand)
                        if not s_data:
                            continue

                        s24, p24, m24 = s_data.get("sales24h", 0), s_data.get("price24h", 0), s_data.get("median24h", 0)
                        s7, p7, m7 = s_data.get("sales7d", 0), s_data.get("price7d", 0), s_data.get("median7d", 0)
                        s30, p30, m30 = s_data.get("sales30d", 0), s_data.get("price30d", 0), s_data.get("median30d", 0)
                        sug_p = s_data.get("suggestedPrice", 0)

                        if p24 == 0 and p7 == 0 and p30 == 0:
                            log_diagnostic(f"[CALIBRACION_COTIZACIONES] Token '{cand}' ignorado (precios todos en 0 K).")
                            continue
                        if s24 > 5_000_000 or s7 > 5_000_000 or s30 > 10_000_000:
                            log_diagnostic(f"[CALIBRACION_COTIZACIONES] Token '{cand}' ignorado (ventas anomalas {s24:,}).")
                            continue
                        if s24 == 0 and s7 == 0 and s30 == 0:
                            continue

                        target_id = q_id or get_last_market_item_id()
                        target_name = get_item_name(target_id) if target_id else "Objeto en cotizacion"

                        log_diagnostic(f"[CALIBRACION_COTIZACIONES] CANDIDATO DETECTADO: '{cand}' para {target_name} (#{target_id})")
                        print("\n" + "=" * 70)
                        print(f"  [CANDIDATO] TOKEN DE COTIZACIONES DETECTADO: '{cand}'")
                        print("=" * 70)
                        print(f"  Objeto detectado : {target_name} (#{target_id})")
                        print(f"  Pestana 24 Horas : {s24:,} ventas (Medio: {p24:,} K | Mediano: {m24:,} K)")
                        print(f"  Pestana 7 Dias   : {s7:,} ventas (Medio: {p7:,} K | Mediano: {m7:,} K)")
                        print(f"  Pestana 30 Dias  : {s30:,} ventas (Medio: {p30:,} K | Mediano: {m30:,} K)")
                        if s_data.get("sales360d", 0) > 0 or s_data.get("price360d", 0) > 0:
                            days_360 = s_data.get("quotation360dDaysObserved", 0)
                            note_360 = " [madurez baja]" if s_data.get("is360dLowConfidence", True) else ""
                            print(f"  Pestana 360 Dias : {s_data.get('sales360d', 0):,} ventas (Medio: {s_data.get('price360d', 0):,} K | {days_360}d){note_360}")
                        print(f"  Precio Sugerido  : {sug_p:,} K")
                        print("-" * 70)
                        print("Coinciden estas estadisticas con el grafico en tu pantalla?")
                        print("Opciones: [s] Confirmar y guardar  |  [n] Probar siguiente token  |  [r] Limpiar descartados  |  [q] Cancelar")
                        try:
                            ans = input("Selecciona [s / n / r / q]: ").strip().lower()
                        except (KeyboardInterrupt, EOFError):
                            ans = "q"

                        if ans in ("s", "si", "y", "yes"):
                            save_keymap_entry("quotations", cand)
                            print(f"\n[OK] Token de cotizaciones ('{cand}') guardado en config/keymap.json.")
                            log_diagnostic(f"[CALIBRACION_COTIZACIONES] TOKEN GUARDADO: '{cand}'")
                            save_captured_quotation(target_id, target_name, s_data)
                            share_token_to_cloud("quotations", cand)
                            input("\nPresiona Enter para continuar...")
                            return
                        elif ans in ("q", "quit", "cancelar", "exit"):
                            print("\n[Calibracion cancelada]")
                            return
                        elif ans in ("r", "reset"):
                            step_rejected.clear()
                            print("\n[INFO] Lista de tokens descartados reiniciada.")
                        else:
                            step_rejected.add(cand)
                            log_diagnostic(f"[CALIBRACION_COTIZACIONES] Usuario descarto token '{cand}'.")
                            print(f"\n[DESCARTADO] Token '{cand}' descartado.")
                            print("[INFO] Continuando escucha en vivo...")

                    print("\n[ESPERA] Abre el grafico de cotizaciones de otro objeto para probar...")

    except KeyboardInterrupt:
        print("\n[Calibracion cancelada por el usuario]")
    finally:
        if sniffer.running:
            sniffer.stop()
