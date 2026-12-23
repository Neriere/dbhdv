# -*- coding: utf-8 -*-
"""
core/items_db.py
Carga, consulta y categorización de ítems de Dofus.
"""
import os
import json
import time
import urllib.request
from core.config import (
    ITEMS_DB_FILE,
    STATIC_DICT_FILE,
    CONFIG_DIR,
    SUITE_DIR,
    PROJECT_ROOT,
    DEFAULT_API_URL,
    log_diagnostic,
)

ITEMS_NAME_MAP = {}
ITEM_CATEGORIES_FILE = os.path.join(CONFIG_DIR, "item_categories.json")
ITEM_CATEGORIES_MAP = {}

CATALOG_LOCAL_FILE = os.path.join(CONFIG_DIR, "items_db.json")
CATALOG_URL = f"{DEFAULT_API_URL}/api/market/items-dictionary?download=1"
CATALOG_MIN_ITEMS = 1000
CATALOG_RETRY_SECONDS = 6 * 3600
_CATALOG_LAST_ATTEMPT = 0.0

def _catalog_stamp(payload):
    meta = payload.get("metadata", {}) if isinstance(payload, dict) else {}
    return str(meta.get("generatedAt", "")) if isinstance(meta, dict) else ""

def download_items_catalog(force=False):
    """
    Descarga el catálogo de nombres desde la API de DBHDV y lo guarda en config/items_db.json.
    No sobrescribe un catálogo local más reciente. Devuelve True si el archivo local cambió.
    """
    global _CATALOG_LAST_ATTEMPT
    now = time.time()
    if not force and (now - _CATALOG_LAST_ATTEMPT) < CATALOG_RETRY_SECONDS:
        return False
    _CATALOG_LAST_ATTEMPT = now

    try:
        req = urllib.request.Request(CATALOG_URL, headers={"User-Agent": "DBHDV-Suite/3.8"})
        with urllib.request.urlopen(req, timeout=25) as resp:
            remote = json.loads(resp.read().decode("utf-8"))
    except Exception as e:
        log_diagnostic(f"No se pudo descargar el catálogo de objetos: {e}")
        return False

    remote_items = remote.get("items") if isinstance(remote, dict) else None
    if not isinstance(remote_items, dict) or len(remote_items) < CATALOG_MIN_ITEMS:
        return False

    if os.path.exists(CATALOG_LOCAL_FILE):
        try:
            with open(CATALOG_LOCAL_FILE, "r", encoding="utf-8") as f:
                local = json.load(f)
            local_items = local.get("items") if isinstance(local, dict) else None
            if isinstance(local_items, dict) and len(local_items) >= CATALOG_MIN_ITEMS:
                if _catalog_stamp(local) >= _catalog_stamp(remote):
                    return False
        except Exception:
            pass

    try:
        os.makedirs(CONFIG_DIR, exist_ok=True)
        tmp_path = CATALOG_LOCAL_FILE + ".tmp"
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(remote, f, ensure_ascii=False)
        os.replace(tmp_path, CATALOG_LOCAL_FILE)
    except Exception as e:
        log_diagnostic(f"No se pudo guardar el catálogo de objetos: {e}")
        return False

    ITEMS_NAME_MAP.clear()
    ITEM_CATEGORIES_MAP.clear()
    return True

def _ingest_items_file(path):
    try:
        with open(path, "r", encoding="utf-8") as f:
            d = json.load(f)
        raw = d.get("items", {}) if isinstance(d, dict) else d
        if isinstance(raw, dict):
            for k, v in raw.items():
                if str(k).isdigit():
                    ik = int(k)
                    if ik not in ITEMS_NAME_MAP:
                        if isinstance(v, dict):
                            ITEMS_NAME_MAP[ik] = v.get("name", f"Objeto #{ik}")
                        elif isinstance(v, str):
                            ITEMS_NAME_MAP[ik] = v
    except Exception:
        pass

def load_items_dictionary():
    global ITEMS_NAME_MAP
    if ITEMS_NAME_MAP:
        return
    if os.path.exists(STATIC_DICT_FILE):
        try:
            with open(STATIC_DICT_FILE, "r", encoding="utf-8") as f:
                d = json.load(f)
                if isinstance(d, dict):
                    ITEMS_NAME_MAP.update({int(k): str(v) for k, v in d.items() if str(k).isdigit()})
        except Exception:
            pass

    for cand_db in [
        os.path.join(CONFIG_DIR, "items_db.json"),
        os.path.join(SUITE_DIR, "items_db.json"),
        os.path.join(PROJECT_ROOT, "scripts", "items_db.json"),
        ITEMS_DB_FILE
    ]:
        if os.path.exists(cand_db):
            _ingest_items_file(cand_db)

    if len(ITEMS_NAME_MAP) < CATALOG_MIN_ITEMS and download_items_catalog(force=True):
        _ingest_items_file(CATALOG_LOCAL_FILE)

    # Sanitizar colisiones corruptas históricas de "Puré pic-feil" (solo 35089 y 666 son legítimos)
    corrupt_keys = [k for k, v in list(ITEMS_NAME_MAP.items()) if str(v).strip().lower() == "puré pic-feil" and k not in (35089, 666)]
    for k in corrupt_keys:
        del ITEMS_NAME_MAP[k]

def refresh_unresolved_names(item_ids):
    """
    Si algún ID no tiene nombre en el catálogo local, intenta descargar un catálogo más reciente
    (como máximo una vez cada 6 horas) y recarga el diccionario. Devuelve la cantidad de IDs sin resolver.
    """
    load_items_dictionary()
    missing = [i for i in set(item_ids) if i not in ITEMS_NAME_MAP]
    if missing and download_items_catalog():
        load_items_dictionary()
        missing = [i for i in missing if i not in ITEMS_NAME_MAP]
    return len(missing)

def get_item_name(item_id):
    load_items_dictionary()
    if item_id in ITEMS_NAME_MAP:
        val = ITEMS_NAME_MAP[item_id]
        if str(val).strip().lower() == "puré pic-feil" and item_id not in (35089, 666):
            del ITEMS_NAME_MAP[item_id]
        else:
            return val
    return f"Objeto #{item_id}"

def is_valid_market_item(item_id):
    """
    Verifica si un item_id corresponde a un objeto comercial legítimo del catálogo.
    Descarta celdas, IDs de mapa, actores o flags espurias del motor (ej. 10, 11, 54).
    """
    if not isinstance(item_id, int) or item_id < 50:
        return False
    load_items_dictionary()
    if item_id not in ITEMS_NAME_MAP:
        return False
    name = str(ITEMS_NAME_MAP.get(item_id, "")).strip()
    if not name or name.startswith("Objeto #"):
        return False
    if name.lower() == "puré pic-feil" and item_id not in (35089, 666):
        return False
    return True

def is_valid_market_ladder(ladders):
    """
    Verifica si una escala de precios de mercadillo (x1, x10, x100, x1000) es económicamente coherente.
    En Dofus, los lotes de mayor tamaño NUNCA cuestan menos kamas totales que los lotes menores.
    Descarta ráfagas de animación/mapa cuyos enteros decodificados son planos o decrecientes.
    """
    if not ladders:
        return False
    for _, lad in ladders:
        if not lad or not any(p > 0 for p in lad):
            continue
        valid_ladder = True
        prev = 0
        for p in lad:
            if p > 0:
                if prev > 0 and p < prev:
                    valid_ladder = False
                    break
                prev = p
        if valid_ladder and any(p >= 10 for p in lad):
            return True
    return False


def load_item_categories():
    global ITEM_CATEGORIES_MAP
    if ITEM_CATEGORIES_MAP:
        return
    for cand in [
        ITEM_CATEGORIES_FILE,
        os.path.join(CONFIG_DIR, "items_db.json"),
        os.path.join(SUITE_DIR, "items_db.json"),
        os.path.join(PROJECT_ROOT, "scripts", "items_db.json"),
    ]:
        if os.path.exists(cand):
            try:
                with open(cand, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    if isinstance(data, dict):
                        cats = data.get("categories", data)
                        if isinstance(cats, dict):
                            for k, v in cats.items():
                                if str(k).isdigit() and isinstance(v, str):
                                    v_low = v.strip().lower()
                                    if "equipo" in v_low:
                                        ITEM_CATEGORIES_MAP[str(k)] = "equipamiento"
                                    elif "consumible" in v_low:
                                        ITEM_CATEGORIES_MAP[str(k)] = "consumibles"
                                    else:
                                        ITEM_CATEGORIES_MAP[str(k)] = v_low
                if len(ITEM_CATEGORIES_MAP) > 1000:
                    break
            except Exception:
                pass

def classify_item(item_id, item_name="", quantity=1):
    """
    Clasifica un objeto en: 'recursos', 'equipamiento' o 'consumibles'.
    Utiliza primero la base de datos de tipos oficiales y luego reglas heurísticas.
    """
    load_item_categories()
    str_id = str(item_id)
    if str_id in ITEM_CATEGORIES_MAP:
        return ITEM_CATEGORIES_MAP[str_id]

    # En Dofus el equipamiento nunca se vende en lotes > 1
    if quantity > 1:
        name_l = (item_name or "").lower()
        if any(w in name_l for w in ("pergamino", "pócima", "pocion", "pan", "pescado", "carne")):
            return "consumibles"
        return "recursos"

    name_l = (item_name or "").lower()
    if any(w in name_l for w in ("pergamino", "pócima", "pocion", "pan", "pescado comestible", "carne comestible", "golosina", "bebida", "poción")):
        return "consumibles"

    EQUIPMENT_KEYWORDS = (
        "amuleto", "anillo", "bota", "botas", "zapato", "zapatos", "sandalia", "sandalias",
        "sombrero", "gorra", "casco", "corona", "diadema", "máscara", "mascara", "capucha",
        "yelmo", "tocado", "coif", "gorro", "boina",
        "capa", "cinturón", "cinturon", "escudo", "trofeo", "espada", "daga", "dagas", "pala", "varita",
        "bastón", "baston", "hacha", "martillo", "arco", "lanza", "guadaña", "guadana", "pico",
        "dofus", "mascota", "mascotura", "montura", "dragopavo", "mulagua", "vueloceronte", "suertudo", "robusto", "rabioso",
        "destructor", "iniciador", "bloqueador", "sabio", "vigoroso", "curador", "frenético", "frenetico",
        "avistador", "nómada", "nomada", "arrollador", "milagroso", "estudioso", "espabilador", "viajero",
        "pavoroso", "devastador", "implacable", "acróbata", "acrobata", "precursor", "hiperactivo",
        "turbulento", "temerario", "miraculoso", "doloroso", "furiador", "insidioso", "inquebrantable"
    )
    if any(w in name_l for w in EQUIPMENT_KEYWORDS):
        return "equipamiento"

    return "recursos"

def classify_batch_market(batch):
    """
    Determina a qué mercadillo pertenece la ráfaga analizando los objetos decodificados.
    Retorna: 'recursos', 'equipamiento' o 'consumibles'.
    """
    if not batch:
        return "recursos"

    has_stacks = any(item.get("quantity", 1) > 1 for item in batch)
    votes = {"equipamiento": 0, "consumibles": 0, "recursos": 0}
    for item in batch:
        cat = classify_item(item.get("itemId"), item.get("name", ""), item.get("quantity", 1))
        votes[cat] += 1

    # Si ningún lote es mayor a 1 y hay equipamiento detectado, es indiscutiblemente equipamiento
    if not has_stacks and votes["equipamiento"] > 0:
        if votes["equipamiento"] >= votes["consumibles"]:
            return "equipamiento"

    return max(votes, key=votes.get)


