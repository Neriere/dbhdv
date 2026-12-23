# -*- coding: utf-8 -*-
"""
calibrator/calibrator_storage.py
Calibrador interactivo de tokens de almacén, inventario y merkasako (Dofus Unity 3.8+).
"""
import sys
import time
import json
import datetime
import threading

from scapy.all import AsyncSniffer, TCP, Raw

from core.config import (
    INVENTORY_OUTPUT,
    init_session_log,
    load_keymap,
    save_keymap_entry,
)
from core.items_db import (
    load_items_dictionary,
    get_item_name,
    is_valid_market_item,
)
from core.protobuf_decoder import (
    extract_type_tokens,
    extract_items_recursive,
)
from calibrator.cloud_sync import (
    share_token_to_cloud,
)


def run_calibrator_storage():
    """
    Calibrador interactivo para descubrir y validar los tokens de inventario y almacenamiento
    (Banco, Inventario del personaje, Cofre de Merkasako o inventario en Mercadillo).
    """
    print("\n" + "=" * 70)
    print("  [CALIBRACION] TOKEN DE ALMACEN, INVENTARIO Y MERKASAKO (DOFUS 3.8+)")
    print("=" * 70)
    print("  Instrucciones:")
    print("  1. Abre el juego Dofus Unity.")
    print("  2. Realiza cualquiera de estas acciones en el juego:")
    print("     • Abre tu Inventario ('I').")
    print("     • Consulta tu Banco con el banquero o abre el cofre de tu Merkasako.")
    print("     • Abre cualquier Mercadillo (ej. Recursos) en la pestana 'VENTA'.")
    print("  3. El calibrador capturara la rafaga TCP en el puerto 5555 y probara cada token")
    print("     buscando la lista de tus objetos reales (ID, cantidad, UID).")
    print("  4. Al detectar tus objetos podras confirmar y guardarlo para tu Almacen Unificado.")
    print("  5. Presiona 'q' o CTRL+C para volver al menu principal en cualquier momento.")
    print("-" * 70)

    init_session_log("CALIBRADOR_ALMACEN")
    load_items_dictionary()
    km = load_keymap()
    known_ignored = {
        km.get("price_list", "kjo"),
        km.get("quotations", "ivo"),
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

    print("[RED] Escuchando trafico TCP (puerto 5555)...")
    print("[INFO] Abre tu Inventario, consulta tu Banco o abre el Mercadillo de Recursos...\n")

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

                if now - last_pkt_time >= 0.6 and len(burst_stream) >= 60:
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
                            if t not in candidate_tokens and t not in known_ignored and t not in step_rejected:
                                candidate_tokens.append(t)

                    for cand in candidate_tokens:
                        cand_bytes = f"type.ankama.com/{cand}".encode("ascii")
                        pos = raw_data.find(cand_bytes)
                        if pos == -1:
                            continue

                        next_pos = raw_data.find(b"type.ankama.com/", pos + len(cand_bytes))
                        cand_slice = raw_data[pos:next_pos] if next_pos != -1 else raw_data[pos:]

                        raw_items = extract_items_recursive(raw_data)
                        if not raw_items:
                            raw_items = extract_items_recursive(cand_slice)

                        accumulated_items = {}
                        for gid, qty, uid in raw_items:
                            if gid and is_valid_market_item(gid) and 1 <= qty <= 200_000_000:
                                key = uid if uid > 0 else (gid, len(accumulated_items))
                                if key not in accumulated_items or qty > accumulated_items[key][1]:
                                    accumulated_items[key] = (gid, qty, uid)

                        valid_items = list(accumulated_items.values())
                        if len(valid_items) < 2:
                            step_rejected.add(cand)
                            continue

                        total_slots = len(valid_items)
                        total_units = sum(q for _, q, _ in valid_items)
                        unique_types = len(set(gid for gid, _, _ in valid_items))

                        print("\n" + "=" * 70)
                        print(f"  [CANDIDATO] TOKEN DE ALMACEN / INVENTARIO DETECTADO: '{cand}'")
                        print("=" * 70)
                        print(f"  • Rafaga analizada  : {len(raw_data):,} bytes")
                        print(f"  • Slots detectados  : {total_slots:,} objetos")
                        print(f"  • Unidades totales  : {total_units:,} unidades")
                        print(f"  • Tipos de recursos : {unique_types:,} diferentes")
                        print("-" * 70)
                        print("  Muestra de objetos encontrados en tus pertenencias:")
                        for i, (gid, qty, _uid) in enumerate(valid_items[:8]):
                            item_name = get_item_name(gid)
                            print(f"    [{i+1}] {item_name} (#{gid}) -> x{qty:,} unidades")
                        if len(valid_items) > 8:
                            print(f"    ... y {len(valid_items) - 8} objetos mas.")
                        print("-" * 70)
                        print("Coinciden estos objetos con tus pertenencias en el juego?")
                        print("Opciones: [s] Confirmar y guardar Almacen Unificado (Inventario + Banco + Merkasako)")
                        print("          [n] Descartar y probar siguiente token")
                        print("          [q] Cancelar y volver al menu principal")
                        try:
                            ans = input("\nSelecciona [s / n / q] (Enter para Confirmar): ").strip().lower()
                        except (KeyboardInterrupt, EOFError):
                            ans = "q"

                        if ans in ("", "s", "si", "y", "yes", "1", "2", "3"):
                            save_keymap_entry("inventory", cand)
                            save_keymap_entry("storage", cand)
                            share_token_to_cloud("inventory", cand)
                            share_token_to_cloud("storage", cand)
                            print(f"\n[OK] Token de Almacen Unificado ('{cand}') guardado en config/keymap.json.")
                        elif ans in ("q", "quit", "cancelar", "exit"):
                            print("\n[Calibracion cancelada]")
                            return
                        else:
                            step_rejected.add(cand)
                            print(f"\n[DESCARTADO] Token '{cand}' descartado. Continuando escucha...")
                            continue

                        try:
                            items_list = [
                                {"uid": str(uid), "itemId": gid, "name": get_item_name(gid), "quantity": qty}
                                for gid, qty, uid in valid_items
                            ]
                            saved_data = {
                                "metadata": {
                                    "capturedAt": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                                    "totalSlots": total_slots,
                                    "totalUnits": total_units,
                                    "uniqueTypes": unique_types,
                                    "tokens": [cand],
                                },
                                "items": items_list,
                            }
                            with open(INVENTORY_OUTPUT, "w", encoding="utf-8") as f:
                                json.dump(saved_data, f, indent=2, ensure_ascii=False)
                            print(f"[GUARDADO] Se guardaron {total_slots} slots en data/banco_inventario_capturado.json")
                        except Exception as e:
                            print(f"[AVISO] No se pudo guardar snapshot local: {e}")

                        input("\nPresiona Enter para continuar...")
                        return

                    if burst_active:
                        print("\n[ESPERA] Abre otro contenedor (Banco, Inventario o Mercadillo) para probar...")

    except KeyboardInterrupt:
        print("\n[Calibracion cancelada por el usuario]")
    finally:
        if sniffer.running:
            sniffer.stop()
