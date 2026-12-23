# -*- coding: utf-8 -*-
"""
sniffers/market_parser.py
Decodificación de precios de mercadillo (HDV) y estado compartido del último ítem visto.
"""
import sys

from core.items_db import (
    is_valid_market_item,
    is_valid_market_ladder,
)
from core.protobuf_decoder import (
    decode_varint,
    decode_packed_varints,
    clean_ladder,
)

MARKET_STATE = {"last_item_id": 0}


def set_last_market_item_id(val):
    item_id = int(val or 0)
    MARKET_STATE["last_item_id"] = item_id
    for mod_name in ("sniffers.market_sniffer", "dofus_suite"):
        mod = sys.modules.get(mod_name)
        if mod is not None:
            try:
                setattr(mod, "LAST_MARKET_ITEM_ID", item_id)
            except Exception:
                pass


def get_last_market_item_id():
    for mod_name in ("dofus_suite", "sniffers.market_sniffer"):
        mod = sys.modules.get(mod_name)
        if mod is not None:
            val = getattr(mod, "LAST_MARKET_ITEM_ID", 0)
            if val and val > 0:
                return int(val)
    return int(MARKET_STATE.get("last_item_id", 0) or 0)


def extract_market_universal(buf):
    item_id = 0
    ladders = []
    offer_prices = []

    def walk(b, depth=0):
        nonlocal item_id
        off = 0
        while off < len(b):
            tag, r = decode_varint(b, off)
            if r == 0:
                break
            off += r
            fnum = tag >> 3
            wtype = tag & 7

            if wtype == 0:
                v, r = decode_varint(b, off)
                off += r
                if depth == 0:
                    if fnum == 3 and (10 <= v <= 70000) and is_valid_market_item(v):
                        item_id = v
                    elif fnum in (1, 2) and (10 <= v <= 70000) and is_valid_market_item(v) and item_id == 0:
                        item_id = v
                elif depth == 1:
                    if fnum == 5 and (10 <= v <= 70000) and is_valid_market_item(v):
                        item_id = v
                    elif fnum in (1, 2, 3) and (10 <= v <= 70000) and is_valid_market_item(v) and item_id == 0:
                        item_id = v
                elif depth == 2:
                    if fnum == 5 and (10 <= v <= 70000) and is_valid_market_item(v):
                        item_id = v
                if depth == 1 and fnum in (2, 3, 4) and 50 <= v <= 2_000_000_000 and v != item_id:
                    offer_prices.append(v)
            elif wtype == 2:
                length, r = decode_varint(b, off)
                off += r
                if off + length > len(b):
                    break
                data = b[off:off + length]
                off += length
                if depth < 3:
                    walk(data, depth + 1)
                if depth <= 2:
                    p_ints = decode_packed_varints(data)
                    cl = clean_ladder(p_ints)
                    if 1 <= len(cl) <= 4 and all(p >= 0 for p in cl) and any(p > 10 for p in cl):
                        if is_valid_market_ladder([(fnum, cl)]):
                            ladders.append((fnum, cl))
            elif wtype == 1:
                off += 8
            elif wtype == 5:
                off += 4
            else:
                break

    walk(buf)
    return item_id, ladders, offer_prices


def parse_market_message(buf, market_token="kjo"):
    """
    Decodifica unicamente paquetes que contienen el TypeURL de mercadillo verificado.
    Localiza la sub-estructura protobuf (tag 0x12) tras el TypeURL para aislar
    los datos reales del objeto e ignorar ruido de envoltorio u otros paquetes.
    """
    if not market_token or market_token == "No calibrado":
        market_token = "kjo"
    t_bytes = f"type.ankama.com/{market_token}".encode("ascii")

    if t_bytes in buf:
        pos = 0
        while True:
            found = buf.find(t_bytes, pos)
            if found == -1:
                break
            tok_end = found + len(t_bytes)
            pos = tok_end

            off_12 = buf.find(bytes([0x12]), tok_end, min(len(buf), tok_end + 30))
            if off_12 == -1:
                sub_payload = buf[tok_end:]
            else:
                off = off_12 + 1
                if off >= len(buf):
                    continue
                payload_len, br = decode_varint(buf, off)
                if br == 0 or off + br + payload_len > len(buf):
                    sub_payload = buf[tok_end:]
                else:
                    off += br
                    sub_payload = buf[off:off + payload_len]

            item_id, ladders, offer_prices = extract_market_universal(sub_payload)
            if item_id >= 10 and (ladders or offer_prices):
                if is_valid_market_item(item_id):
                    set_last_market_item_id(item_id)
                    return item_id, ladders, offer_prices

    return 0, [], []


def calculate_quick_price(is_equip, prices):
    """
    Calcula el precio de referencia rapido a partir de la lista de ofertas o escalas del mercadillo.
    """
    if is_equip:
        valid = [int(p) for p in prices if isinstance(p, (int, float)) and p >= 50]
        if not valid:
            return 0
        valid.sort()
        if len(valid) == 1:
            return valid[0]
        elif len(valid) == 2:
            return round((valid[0] + valid[1]) / 2)
        else:
            std = [p for p in valid if p <= valid[0] * 1.8]
            use = std if std else valid
            low = use[:min(3, len(use))]
            low_avg = sum(low) / len(low)
            med = use[len(use) // 2]
            return round(low_avg * 0.7 + med * 0.3)
    else:
        cl = clean_ladder(prices)
        p1 = cl[0] if len(cl) > 0 else 0
        p10 = cl[1] if len(cl) > 1 else 0
        p100 = cl[2] if len(cl) > 2 else 0
        p1000 = cl[3] if len(cl) > 3 else 0
        lots = []
        if p1 > 0:
            lots.append((p1, 0.40))
        if p10 > 0:
            lots.append((round(p10 / 10.0), 0.30))
        if p100 > 0:
            lots.append((round(p100 / 100.0), 0.20))
        if p1000 > 0:
            lots.append((round(p1000 / 1000.0), 0.10))
        if not lots:
            return 0
        tot_w = sum(w for _, w in lots)
        return round(sum(u * w for u, w in lots) / tot_w)
