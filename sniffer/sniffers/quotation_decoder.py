# -*- coding: utf-8 -*-
"""
sniffers/quotation_decoder.py
Decodificación de cotizaciones de mercado (24h, 7d, 30d y 360d) en Dofus Unity 3.8+.
"""
import os
import time
import json
import datetime

from core.config import QUOTATIONS_OUTPUT
from core.items_db import is_valid_market_item
from core.protobuf_decoder import (
    decode_varint,
    extract_type_tokens,
)
from sniffers.market_parser import get_last_market_item_id


def save_captured_quotation(item_id, item_name, quotation_data):
    """
    Guarda o actualiza la cotizacion capturada de un item en data/cotizaciones_capturadas.json.
    """
    try:
        data = {}
        if os.path.exists(QUOTATIONS_OUTPUT):
            try:
                with open(QUOTATIONS_OUTPUT, "r", encoding="utf-8") as f:
                    data = json.load(f)
            except Exception:
                data = {}
        if not isinstance(data, dict) or "items" not in data:
            data = {
                "metadata": {
                    "lastUpdated": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                    "totalItems": 0,
                },
                "items": {},
            }
        data["items"][str(item_id)] = {
            "itemId": item_id,
            "name": item_name,
            "capturedAt": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            **quotation_data,
        }
        data["metadata"]["totalItems"] = len(data["items"])
        data["metadata"]["lastUpdated"] = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with open(QUOTATIONS_OUTPUT, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
    except Exception:
        pass


def _parse_iso_timestamp(date_str):
    if not date_str or not any(c.isdigit() for c in date_str):
        return 0
    try:
        cleaned = date_str.split(".")[0].replace("Z", "+00:00")
        return datetime.datetime.fromisoformat(cleaned).timestamp()
    except Exception:
        return 0


def _decode_quotation_payload(payload_data, now_ts=None):
    entries_24h = []
    entries_30d = []
    entries_360d = []
    item_id_found = 0

    p_off = 0
    while p_off < len(payload_data):
        tag_e, r_e = decode_varint(payload_data, p_off)
        if r_e == 0:
            break
        p_off += r_e
        fnum_e = tag_e >> 3
        wtype_e = tag_e & 7

        if wtype_e == 0:
            v_val, r_v = decode_varint(payload_data, p_off)
            if r_v == 0:
                break
            p_off += r_v
            if is_valid_market_item(v_val):
                item_id_found = v_val
            continue
        elif wtype_e == 2:
            len_e, r_len_e = decode_varint(payload_data, p_off)
            if r_len_e == 0 or p_off + r_len_e + len_e > len(payload_data):
                break
            p_off += r_len_e
            entry_buf = payload_data[p_off:p_off + len_e]
            p_off += len_e
        elif wtype_e == 1:
            p_off += 8
            continue
        elif wtype_e == 5:
            p_off += 4
            continue
        else:
            break

        e_off = 0
        varints = {}
        strings = {}
        while e_off < len(entry_buf):
            t_f, r_f = decode_varint(entry_buf, e_off)
            if r_f == 0:
                break
            e_off += r_f
            f_num = t_f >> 3
            w_type = t_f & 7
            if w_type == 0:
                v_val, r_v = decode_varint(entry_buf, e_off)
                if r_v == 0:
                    break
                e_off += r_v
                varints[f_num] = v_val
            elif w_type == 2:
                l_str, r_s = decode_varint(entry_buf, e_off)
                if r_s == 0 or e_off + r_s + l_str > len(entry_buf):
                    break
                e_off += r_s
                strings[f_num] = entry_buf[e_off:e_off + l_str].decode("utf-8", errors="ignore")
                e_off += l_str
            elif w_type == 1:
                e_off += 8
            elif w_type == 5:
                e_off += 4
            else:
                break

        # Distincion de protocolo Dofus 3.6 legacy vs 3.7 (ire) vs 3.8+ (ivo)
        is_v38_format = False
        if 4 in strings and varints.get(3, 0) < 1_000_000_000:
            is_v38_format = True
            vol = varints.get(1, 1)
            price = varints.get(2, 0)
            iid = varints.get(3, 0)
            date_str = strings.get(4, "")
            if iid > 0 and is_valid_market_item(iid):
                item_id_found = iid
            ts = _parse_iso_timestamp(date_str)
            entry = {"date": date_str, "price": price, "volume": vol, "item_id": iid, "ts": ts}
        elif 3 in strings:
            price = varints.get(1, 0)
            iid = varints.get(2, 0)
            date_str = strings.get(3, "")
            vol = varints.get(4, 1)
            if iid > 0 and is_valid_market_item(iid):
                item_id_found = iid
            ts = _parse_iso_timestamp(date_str)
            entry = {"date": date_str, "price": price, "volume": vol, "item_id": iid, "ts": ts}
        elif 2 in strings:
            vol = varints.get(1, 1)
            date_str = strings.get(2, "")
            price = varints.get(3, 0)
            iid = varints.get(4, 0)
            if price == 0 and 4 in varints and not is_valid_market_item(varints[4]):
                price = varints[4]
                iid = 0
            if iid > 0:
                item_id_found = iid
            ts = _parse_iso_timestamp(date_str)
            entry = {"date": date_str, "price": price, "volume": vol, "item_id": iid, "ts": ts}
        else:
            price = varints.get(1, 0)
            v2 = varints.get(2, 0)
            v3 = varints.get(3, 0)
            raw_date = varints.get(4, 0)
            date_str = strings.get(4, "") or strings.get(5, "") or strings.get(2, "")

            if item_id_found > 0:
                if v2 == item_id_found:
                    iid = v2
                    vol = v3 if v3 > 0 else 1
                else:
                    iid = item_id_found
                    vol = v2 if v2 > 0 else 1
            else:
                if is_valid_market_item(v2):
                    iid = v2
                    vol = v3 if v3 > 0 else 1
                    item_id_found = iid
                elif is_valid_market_item(v3):
                    iid = v3
                    vol = v2 if v2 > 0 else 1
                    item_id_found = iid
                else:
                    iid = v2
                    vol = v3 if v3 > 0 else 1
                    if iid > 0:
                        item_id_found = iid

            ts = 0
            if raw_date > 0:
                if raw_date > 1_000_000_000_000:
                    ts = raw_date / 1000.0
                elif raw_date > 1_000_000_000:
                    ts = float(raw_date)
            if ts == 0:
                ts = _parse_iso_timestamp(date_str)
            entry = {"date": date_str, "price": price, "volume": vol, "item_id": iid, "ts": ts}

        if entry and (entry["price"] > 0 or entry["volume"] > 0):
            if is_v38_format:
                if fnum_e == 1:
                    entries_24h.append(entry)
                elif fnum_e == 2:
                    entries_30d.append(entry)
                elif fnum_e == 3:
                    entries_360d.append(entry)
            elif fnum_e == 1:
                entries_24h.append(entry)
            elif fnum_e == 2:
                entries_30d.append(entry)
            else:
                entries_30d.append(entry)

    if not entries_24h and not entries_30d and not entries_360d:
        return 0, None, None

    if not entries_30d and len(entries_24h) > 24:
        entries_30d = entries_24h
        entries_24h = []

    if entries_24h:
        entries_24h.sort(key=lambda e: e.get("ts", 0))
    if entries_30d:
        entries_30d.sort(key=lambda e: e.get("ts", 0))
    if entries_360d:
        entries_360d.sort(key=lambda e: e.get("ts", 0))

    all_ts = [e["ts"] for e in (entries_24h + entries_30d + entries_360d) if e.get("ts", 0) > 0]
    max_ts = max(all_ts) if all_ts else 0

    ref_now = now_ts if now_ts is not None else (max_ts if max_ts > 0 else time.time())
    cutoff_7d = ref_now - (7 * 86400 + 3600)

    def calculate_weighted_median(items):
        sorted_items = sorted(items, key=lambda x: x[0])
        total_vol = sum(x[1] for x in sorted_items)
        if total_vol == 0:
            return 0
        half_vol = total_vol / 2.0
        cum_vol = 0
        for p, v in sorted_items:
            cum_vol += v
            if cum_vol >= half_vol:
                return p
        return sorted_items[-1][0] if sorted_items else 0

    calc_24h = entries_24h[-22:] if len(entries_24h) >= 22 else entries_24h
    sales24h = sum(e["volume"] for e in calc_24h)
    w_sum_24 = sum(e["price"] * e["volume"] for e in calc_24h)
    price24h = (w_sum_24 // sales24h) if sales24h > 0 else 0
    pairs_24 = [(e["price"], e["volume"]) for e in calc_24h if e["price"] > 0 and e["volume"] > 0]
    median24h = calculate_weighted_median(pairs_24) if pairs_24 else price24h

    sales30d = sum(e["volume"] for e in entries_30d)
    w_sum_30 = sum(e["price"] * e["volume"] for e in entries_30d)
    price30d = (w_sum_30 // sales30d) if sales30d > 0 else 0
    pairs_30 = [(e["price"], e["volume"]) for e in entries_30d if e["price"] > 0 and e["volume"] > 0]
    median30d = calculate_weighted_median(pairs_30) if pairs_30 else price30d

    if len(entries_30d) >= 28:
        entries_7d = entries_30d[-8:]
    elif any(e.get("ts", 0) > 0 for e in entries_30d):
        entries_7d = [e for e in entries_30d if e.get("ts", 0) >= cutoff_7d]
    else:
        entries_7d = entries_30d[-8:] if len(entries_30d) >= 8 else entries_30d

    sales7d = sum(e["volume"] for e in entries_7d)
    w_sum_7 = sum(e["price"] * e["volume"] for e in entries_7d)
    price7d = (w_sum_7 // sales7d) if sales7d > 0 else 0
    pairs_7 = [(e["price"], e["volume"]) for e in entries_7d if e["price"] > 0 and e["volume"] > 0]
    median7d = calculate_weighted_median(pairs_7) if pairs_7 else price7d

    if sales24h > sales7d:
        sales7d = sales24h
        if price7d == 0 and price24h > 0:
            price7d = price24h
            median7d = median24h
    if sales7d > sales30d:
        sales30d = sales7d
        if price30d == 0 and price7d > 0:
            price30d = price7d
            median30d = median7d

    if sales24h == 0 and sales7d == 0:
        avg_daily = 0.0
    elif sales30d > 0:
        avg_daily = round(sales30d / 30.0, 1)
    elif sales7d > 0:
        avg_daily = round(sales7d / 7.0, 1)
    else:
        avg_daily = float(sales24h)

    def get_robust_period_price(price, median, vol=0):
        if median > 0 and price > 0:
            if price > median * 1.8:
                return median
            if vol >= 2 and median < price:
                return round(median * 0.70 + price * 0.30)
            if price < median * 0.5:
                return median
            return price
        return median if median > 0 else price

    p24_rep = get_robust_period_price(price24h, median24h, sales24h) if (sales24h > 0 and (price24h > 0 or median24h > 0)) else 0
    p7_rep = get_robust_period_price(price7d, median7d, sales7d) if (sales7d > 0 and (price7d > 0 or median7d > 0)) else 0
    p30_rep = get_robust_period_price(price30d, median30d, sales30d) if (sales30d > 0 and (price30d > 0 or median30d > 0)) else 0

    is_active_downtrend = sales24h >= 3 and p24_rep > 0 and p7_rep > 0 and p24_rep < p7_rep * 0.65

    vol_periods = []
    if p24_rep > 0:
        vol_periods.append({"w": 0.80 if is_active_downtrend else 0.45, "p": p24_rep})
    if p7_rep > 0:
        vol_periods.append({"w": 0.15 if is_active_downtrend else 0.35, "p": p7_rep})
    if p30_rep > 0:
        vol_periods.append({"w": 0.05 if is_active_downtrend else 0.20, "p": p30_rep})

    if vol_periods:
        tot_w = sum(vp["w"] for vp in vol_periods)
        suggested_price = int(round(sum(vp["p"] * vp["w"] for vp in vol_periods) / tot_w))
        if is_active_downtrend and suggested_price > p24_rep * 1.4:
            suggested_price = int(round(p24_rep * 1.4))
    else:
        suggested_price = p24_rep or p7_rep or p30_rep or 0

    sales_data = {
        "sales24h": sales24h,
        "price24h": price24h if sales24h > 0 else 0,
        "median24h": median24h if sales24h > 0 else 0,
        "sales7d": sales7d,
        "price7d": price7d if sales7d > 0 else 0,
        "median7d": median7d if sales7d > 0 else 0,
        "sales30d": sales30d,
        "price30d": price30d if sales30d > 0 else 0,
        "median30d": median30d if sales30d > 0 else 0,
        "avgDailySales": avg_daily,
        "suggestedPrice": suggested_price,
        "medianPrice": median24h or median7d or median30d or 0,
        "updatedAt": int(time.time() * 1000),
    }

    if entries_360d:
        sales360d = sum(e["volume"] for e in entries_360d)
        w_sum_360 = sum(e["price"] * e["volume"] for e in entries_360d)
        price360d = (w_sum_360 // sales360d) if sales360d > 0 else 0
        pairs_360 = [(e["price"], e["volume"]) for e in entries_360d if e["price"] > 0 and e["volume"] > 0]
        median360d = calculate_weighted_median(pairs_360) if pairs_360 else price360d
        unique_days = {e["date"][:10] for e in entries_360d if len(e.get("date", "")) >= 10}
        days_observed = len(unique_days) if unique_days else len(entries_360d)
        sales_data["sales360d"] = sales360d
        sales_data["price360d"] = price360d if sales360d > 0 else 0
        sales_data["median360d"] = median360d if sales360d > 0 else 0
        sales_data["quotation360dDaysObserved"] = days_observed
        sales_data["is360dLowConfidence"] = days_observed < 180

    if not item_id_found:
        item_id_found = get_last_market_item_id()

    return item_id_found, sales_data, entries_30d or entries_24h or entries_360d


def parse_quotation_request(payload):
    """
    Decodifica peticiones salientes (cliente -> servidor) de cotizaciones ('type.ankama.com/iqp').
    Extrae de forma anticipada el item_id solicitado antes de recibir la respuesta.
    """
    if not payload or b"type.ankama.com/iqp" not in payload:
        return 0
    idx = payload.find(b"type.ankama.com/iqp")
    after = payload[idx + len(b"type.ankama.com/iqp"):]
    off = 0
    while off < len(after):
        tag, r = decode_varint(after, off)
        if r == 0:
            off += 1
            continue
        off += r
        wt = tag & 7
        if wt == 0:
            val, r2 = decode_varint(after, off)
            off += r2
            if val > 0 and is_valid_market_item(val):
                return val
        elif wt == 2:
            sub_len, r2 = decode_varint(after, off)
            off += r2
            sub_buf = after[off:off + sub_len]
            off += sub_len
            s_off = 0
            while s_off < len(sub_buf):
                s_tag, sr = decode_varint(sub_buf, s_off)
                if sr == 0:
                    s_off += 1
                    continue
                s_off += sr
                s_wt = s_tag & 7
                if s_wt == 0:
                    s_val, sr2 = decode_varint(sub_buf, s_off)
                    s_off += sr2
                    if s_val > 0 and is_valid_market_item(s_val):
                        return s_val
                elif s_wt == 2:
                    s_l, sr2 = decode_varint(sub_buf, s_off)
                    s_off += sr2 + s_l
                elif s_wt == 1:
                    s_off += 8
                elif s_wt == 5:
                    s_off += 4
                else:
                    s_off += 1
        elif wt == 1:
            off += 8
        elif wt == 5:
            off += 4
        else:
            off += 1
    return 0


def parse_quotation_message(payload, quotation_token=None, now_ts=None):
    """
    Decodifica paquetes Ankama Protobuf Any de la ventana de Cotizaciones del Mercado.
    Extrae las series temporales de 24h, 7d, 30d y 360d (informativa).
    """
    if not payload:
        return 0, None, None, ""

    candidate_headers = []
    if quotation_token and quotation_token != "No calibrado":
        candidate_headers = [f"type.ankama.com/{quotation_token}".encode("ascii")]
    else:
        for tok, _ in extract_type_tokens(payload):
            hdr = f"type.ankama.com/{tok}".encode("ascii")
            if hdr not in candidate_headers:
                candidate_headers.append(hdr)

    for target_header in candidate_headers:
        if target_header not in payload:
            continue
        try:
            tok_name = target_header.decode("ascii", errors="ignore").replace("type.ankama.com/", "")
            idx = payload.find(target_header)
            tok_end = idx + len(target_header)

            off_12 = payload.find(bytes([0x12]), tok_end, min(len(payload), tok_end + 32))
            if off_12 != -1:
                off = off_12 + 1
                len2, r2_len = decode_varint(payload, off)
                off += r2_len
                payload_data = payload[off:off + len2] if len2 > 0 else payload[off:]
            else:
                _, r2 = decode_varint(payload, tok_end)
                off = tok_end + r2
                len2, r2_len = decode_varint(payload, off)
                off += r2_len
                payload_data = payload[off:off + len2] if len2 > 0 else payload[off:]

            if len(payload_data) < 10:
                continue

            item_id_found, sales_data, raw_entries = _decode_quotation_payload(payload_data, now_ts)
            if sales_data and (
                sales_data.get("sales24h", 0) > 0
                or sales_data.get("sales30d", 0) > 0
                or sales_data.get("sales360d", 0) > 0
                or sales_data.get("price24h", 0) > 0
                or sales_data.get("price30d", 0) > 0
                or sales_data.get("price360d", 0) > 0
            ):
                return item_id_found, sales_data, raw_entries, tok_name
        except Exception:
            continue

    return 0, None, None, ""
