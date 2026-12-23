#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Extractor local directo para clientes Dofus Unity (3.8+).
Lee los AssetBundles de StreamingAssets/Content/Data y los archivos binarios
Content/I18n/{es,fr,en}.bin con UnityPy, genera un JSON normalizado compatible
con DBHDV e informa la cobertura exacta y los campos que requieren fallback.
"""
import argparse
import json
import os
import re
import struct
import sys
import time
import urllib.request
import warnings

warnings.filterwarnings("ignore")

DEFAULT_DOFUS_DIR = os.environ.get(
    "DOFUS_INSTALL_DIR",
    r"C:\Users\diego\AppData\Local\Ankama\Games\dofus",
)
DEFAULT_OUT = os.path.join("sniffer", ".cache", "dofus_patch_extracted.json")
DOFUSDB_BASE = "https://api.dofusdb.fr"


def read_version_info(streaming_assets_dir):
    version_path = os.path.join(streaming_assets_dir, "version")
    info = {"version": "unknown", "buildDate": ""}
    if not os.path.exists(version_path):
        return info
    with open(version_path, "r", encoding="utf-8", errors="replace") as f:
        for line in f:
            line = line.strip()
            if line.startswith("Version="):
                info["version"] = line.split("=", 1)[1].strip()
            elif line.startswith("BuildDate="):
                info["buildDate"] = line.split("=", 1)[1].strip()
    return info


def detect_unity_version(dofus_data_dir):
    ggm_path = os.path.join(dofus_data_dir, "globalgamemanagers")
    if os.path.exists(ggm_path):
        with open(ggm_path, "rb") as f:
            head = f.read(512)
        m = re.search(rb"(\d{4}\.\d+\.\d+[a-z]\d+)", head)
        if m:
            return m.group(1).decode("ascii")
    return "6000.3.16f1"


def load_i18n_bin(path):
    if not os.path.exists(path):
        return {}
    with open(path, "rb") as f:
        data = f.read()
    pos = 1 + data[0]
    count = struct.unpack_from("<I", data, pos)[0]
    pos += 4
    out = {}
    for i in range(count):
        tid, off = struct.unpack_from("<II", data, pos + i * 8)
        p = off
        slen = 0
        shift = 0
        while True:
            b = data[p]
            p += 1
            slen |= (b & 0x7F) << shift
            if not (b & 0x80):
                break
            shift += 7
        out[tid] = data[p : p + slen].decode("utf-8", errors="replace")
    return out


def load_unity_table(UnityPy, data_dir, bundle_name):
    bpath = os.path.join(data_dir, bundle_name)
    if not os.path.exists(bpath):
        raise FileNotFoundError(f"Bundle no encontrado: {bpath}")
    env = UnityPy.load(bpath)
    for obj in env.objects:
        if obj.type.name == "MonoBehaviour":
            tree = obj.read_typetree()
            refs = {r["rid"]: r for r in tree.get("references", {}).get("RefIds", [])}
            ob = tree.get("objectsById", {})
            records = {}
            for k, v in zip(ob.get("m_keys", []), ob.get("m_values", [])):
                if isinstance(v, dict) and "rid" in v and len(v) == 1:
                    ref = refs.get(v["rid"], {})
                    data = dict(ref.get("data", {}))
                    data["_class"] = ref.get("type", {}).get("class", "")
                    records[int(k)] = data
                else:
                    records[int(k)] = v
            return records, refs
    return {}, {}


def fetch_dofusdb_item(item_id):
    url = f"{DOFUSDB_BASE}/items/{item_id}?lang=es"
    req = urllib.request.Request(url, headers={"User-Agent": "DBHDV-LocalExtractor/3.8"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main():
    parser = argparse.ArgumentParser(description="Extractor local de datos Dofus Unity 3.8+")
    parser.add_argument("--dofus-dir", default=DEFAULT_DOFUS_DIR)
    parser.add_argument("--out", default=DEFAULT_OUT)
    parser.add_argument("--no-fallback-dofusdb", action="store_true")
    args = parser.parse_args()

    dofus_data_dir = os.path.join(args.dofus_dir, "Dofus_Data")
    streaming_assets = os.path.join(dofus_data_dir, "StreamingAssets")
    data_dir = os.path.join(streaming_assets, "Content", "Data")
    i18n_dir = os.path.join(streaming_assets, "Content", "I18n")

    if not os.path.isdir(data_dir):
        print(f"[ERROR] No existe la carpeta de datos: {data_dir}", file=sys.stderr)
        sys.exit(2)

    try:
        import UnityPy
    except ImportError:
        print("[ERROR] UnityPy no esta instalado. Ejecuta: pip install UnityPy", file=sys.stderr)
        sys.exit(3)

    version_info = read_version_info(streaming_assets)
    unity_version = detect_unity_version(dofus_data_dir)
    UnityPy.config.FALLBACK_UNITY_VERSION = unity_version

    print(f"[Local Extract] Cliente Dofus {version_info['version']} (Unity {unity_version})")
    print(f"[Local Extract] BuildDate: {version_info['buildDate']}")

    t0 = time.time()
    es = load_i18n_bin(os.path.join(i18n_dir, "es.bin"))
    fr = load_i18n_bin(os.path.join(i18n_dir, "fr.bin"))
    en = load_i18n_bin(os.path.join(i18n_dir, "en.bin"))
    print(f"[Local Extract] I18n cargado: es={len(es):,}, fr={len(fr):,}, en={len(en):,}")

    item_types, _ = load_unity_table(UnityPy, data_dir, "data_assets_itemtypesdataroot.asset.bundle")
    effects_meta, _ = load_unity_table(UnityPy, data_dir, "data_assets_effectsdataroot.asset.bundle")
    raw_recipes, _ = load_unity_table(UnityPy, data_dir, "data_assets_recipesdataroot.asset.bundle")
    raw_items, item_refs = load_unity_table(UnityPy, data_dir, "data_assets_itemsdataroot.asset.bundle")
    raw_hunts, _ = load_unity_table(UnityPy, data_dir, "data_assets_legendarytreasurehuntsdataroot.asset.bundle")
    raw_monsters, _ = load_unity_table(UnityPy, data_dir, "data_assets_monstersdataroot.asset.bundle")
    raw_sets, set_refs = load_unity_table(UnityPy, data_dir, "data_assets_itemsetsdataroot.asset.bundle")
    raw_jobs, _ = load_unity_table(UnityPy, data_dir, "data_assets_jobsdataroot.asset.bundle")

    print(
        f"[Local Extract] Bundles cargados en {time.time() - t0:.1f}s: "
        f"items={len(raw_items):,}, recipes={len(raw_recipes):,}, "
        f"types={len(item_types):,}, effects={len(effects_meta):,}, "
        f"monsters={len(raw_monsters):,}, hunts={len(raw_hunts):,}, "
        f"sets={len(raw_sets):,}, jobs={len(raw_jobs):,}"
    )

    # Normalizar recetas
    recipes = []
    recipe_result_ids = set()
    recipes_by_result = {}
    for rid, r in sorted(raw_recipes.items()):
        result_id = int(r.get("resultId") or rid)
        ing_ids = [int(x) for x in r.get("ingredientIds", [])]
        qtys = [int(x) for x in r.get("quantities", [])]
        if result_id <= 0 or not ing_ids:
            continue
        recipe_result_ids.add(result_id)
        item_ref = raw_items.get(result_id, {})
        t_ref = item_types.get(int(item_ref.get("typeId") or 0), {})
        craft_xp = item_ref.get("craftXpRatio", -1)
        if craft_xp is None or craft_xp < 0:
            craft_xp = t_ref.get("craftXpRatio", -1)
        norm_r = {
            "id": result_id,
            "resultId": result_id,
            "ingredientIds": ing_ids,
            "quantities": qtys,
        }
        job_id = int(r.get("jobId") or 0)
        if job_id > 0:
            norm_r["jobId"] = job_id
        if isinstance(craft_xp, (int, float)) and craft_xp >= 0:
            norm_r["craftXpRatio"] = craft_xp
        cond = item_ref.get("craftConditionalCriterion") or ""
        if cond:
            norm_r["craftConditionalCriterion"] = cond
        recipes.append(norm_r)
        recipes_by_result[result_id] = norm_r

    # Normalizar items
    items = []
    items_missing_es = []
    items_missing_type = 0
    items_with_effects = 0
    maps_174 = []
    frags_175 = []
    dofusdb_fallback_count = 0

    for iid, it in sorted(raw_items.items()):
        name_id = int(it.get("nameId") or 0)
        name_es = (es.get(name_id) or "").strip()
        name_fr = (fr.get(name_id) or "").strip()
        name_en = (en.get(name_id) or "").strip()
        if not name_es:
            items_missing_es.append(iid)
            name_es = name_fr or name_en or ""

        type_id = int(it.get("typeId") or 0)
        t_meta = item_types.get(type_id)
        if not t_meta:
            items_missing_type += 1
            t_meta = {}
        t_name_id = int(t_meta.get("nameId") or 0)
        t_name_es = (es.get(t_name_id) or "").strip()
        t_name_fr = (fr.get(t_name_id) or "").strip()
        t_name_en = (en.get(t_name_id) or "").strip()
        cat_id = int(t_meta.get("categoryId") or 0)
        super_type_id = int(t_meta.get("superTypeId") or 0)
        super_cat_id = cat_id + 1 if t_meta else 0

        resolved_effects = []
        for pe in it.get("possibleEffects", []) or []:
            ed = item_refs.get(pe.get("rid"), {}).get("data") if isinstance(pe, dict) and "rid" in pe else pe
            if not isinstance(ed, dict):
                continue
            action_id = int(ed.get("actionId") or 0)
            if action_id <= 0:
                continue
            ef_meta = effects_meta.get(action_id, {})
            dice_num = int(ed.get("diceNum") or 0)
            dice_side = int(ed.get("diceSide") or 0)
            val = int(ed.get("value") or 0)
            resolved_effects.append({
                "effectId": action_id,
                "characteristic": int(ef_meta.get("characteristic", -1)),
                "category": int(ef_meta.get("category", 0)),
                "elementId": int(ed.get("effectElement", -1)),
                "from": dice_num if dice_num != 0 else val,
                "to": dice_side,
            })

        if resolved_effects:
            items_with_effects += 1

        flags = int(it.get("m_flags") or 0)
        craft_xp = it.get("craftXpRatio", -1)
        if craft_xp is None or craft_xp < 0:
            craft_xp = t_meta.get("craftXpRatio", -1)

        desc_id = int(it.get("descriptionId") or 0)
        desc_es = (es.get(desc_id) or "").strip()

        norm_item = {
            "id": int(iid),
            "name": {
                "es": name_es or f"Objeto #{iid}",
                "fr": name_fr or name_es,
                "en": name_en or name_es,
            },
            "level": int(it.get("level") or 1),
            "typeId": type_id,
            "superTypeId": super_type_id or None,
            "iconId": int(it.get("iconId") or 0),
            "price": float(it.get("price") or 0),
            "hasRecipe": iid in recipe_result_ids,
            "exchangeable": bool(flags & 4),
            "isSaleable": bool(flags & 1024),
            "secretRecipe": bool(flags & 256),
            "type": {
                "id": type_id,
                "superTypeId": super_type_id,
                "categoryId": cat_id,
                "superCategoryId": super_cat_id,
                "name": {
                    "es": t_name_es,
                    "fr": t_name_fr,
                    "en": t_name_en,
                },
            },
            "effects": resolved_effects,
            "possibleEffects": resolved_effects,
        }
        if desc_es:
            norm_item["description"] = {"es": desc_es}
        if isinstance(craft_xp, (int, float)) and craft_xp >= 0:
            norm_item["craftXpRatio"] = craft_xp
        for ck in ("craftConditionalCriterion", "craftVisibleCriterion", "craftFeasibleCriterion"):
            cv = it.get(ck) or ""
            if cv:
                norm_item[ck] = cv
        item_set_id = int(it.get("itemSetId") or -1)
        if item_set_id > 0:
            norm_item["itemSetId"] = item_set_id
        nuggets = float(it.get("recyclingNuggets") or 0)
        if nuggets > 0:
            norm_item["recyclingNuggets"] = round(nuggets, 4)
        real_weight = int(it.get("realWeight") or 0)
        if real_weight > 0:
            norm_item["realWeight"] = real_weight
        drop_ids = it.get("dropMonsterIds") or []
        if drop_ids:
            seen_m = {}
            for mid in drop_ids:
                mon = raw_monsters.get(int(mid))
                if not mon:
                    continue
                mname = (es.get(int(mon.get("nameId") or 0)) or "").strip()
                if not mname:
                    continue
                is_priority = bool(mon.get("correspondingMiniBossId") or mon.get("isBounty"))
                if mname not in seen_m or (is_priority and not seen_m[mname]):
                    seen_m[mname] = is_priority
            if seen_m:
                ordered_m = sorted(seen_m.keys(), key=lambda n: (0 if seen_m[n] else 1, n.lower()))
                norm_item["dropMonsters"] = ordered_m[:5]
                norm_item["dropMonstersCount"] = len(ordered_m)

        items.append(norm_item)
        if type_id == 174:
            maps_174.append(norm_item)
        elif type_id == 175:
            frags_175.append(norm_item)

    # Fallback puntual a DofusDB solo para items sin nombre en espanol
    if not args.no_fallback_dofusdb and items_missing_es:
        items_by_id = {x["id"]: x for x in items}
        still_missing = []
        for iid in items_missing_es[:50]:
            try:
                remote = fetch_dofusdb_item(iid)
                rname_es = ((remote.get("name") or {}).get("es") or "").strip()
                if rname_es and iid in items_by_id:
                    items_by_id[iid]["name"]["es"] = rname_es
                    dofusdb_fallback_count += 1
                else:
                    still_missing.append(iid)
                time.sleep(0.25)
            except Exception:
                still_missing.append(iid)
        items_missing_es = still_missing

    # Cacerias legendarias
    legendary_hunts = []
    hunt_map_ids = set()
    for hid, h in sorted(raw_hunts.items()):
        mid = int(h.get("mapItemId") or 0)
        mon_id = int(h.get("monsterId") or 0)
        chest_id = int(h.get("chestId") or 0)
        hunt_map_ids.add(mid)
        mon = raw_monsters.get(mon_id, {})
        mon_name_id = int(mon.get("nameId") or 0)
        legendary_hunts.append({
            "id": int(hid),
            "level": int(h.get("level") or 0),
            "mapItemId": mid,
            "monsterId": mon_id,
            "monsterNameEs": (es.get(mon_name_id) or "").strip(),
            "monsterNameFr": (fr.get(mon_name_id) or "").strip(),
            "chestId": chest_id,
            "xpRatio": float(h.get("xpRatio") or 0),
            "hasRecipe": mid in recipes_by_result,
        })

    upcoming_unpublished_maps = [
        m["id"]
        for m in maps_174
        if (not m["isSaleable"]) or (m["id"] not in hunt_map_ids)
    ]

    # Sets no cosmeticos y oficios
    item_sets = []
    for sid, s in sorted(raw_sets.items()):
        if s.get("isCosmetic"):
            continue
        s_name_id = int(s.get("nameId") or 0)
        s_items = [int(x) for x in (s.get("items") or []) if int(x) > 0]
        if not s_items:
            continue
        bonus_by_pieces = {}
        for idx, tier in enumerate(s.get("effects") or []):
            if idx < 1:
                continue
            vals = tier.get("values", []) if isinstance(tier, dict) else tier
            resolved_tier = []
            for entry in vals or []:
                ed = set_refs.get(entry.get("rid"), {}).get("data") if isinstance(entry, dict) and "rid" in entry else entry
                if not isinstance(ed, dict):
                    continue
                aid = int(ed.get("actionId") or 0)
                if aid <= 0:
                    continue
                ef_meta = effects_meta.get(aid, {})
                d_num = int(ed.get("diceNum") or 0)
                d_side = int(ed.get("diceSide") or 0)
                val = int(ed.get("value") or 0)
                resolved_tier.append({
                    "effectId": aid,
                    "characteristic": int(ef_meta.get("characteristic", -1)),
                    "from": d_num if d_num != 0 else val,
                    "to": d_side,
                })
            if resolved_tier:
                bonus_by_pieces[str(idx + 1)] = resolved_tier
        item_sets.append({
            "id": int(sid),
            "nameEs": (es.get(s_name_id) or f"Set #{sid}").strip(),
            "nameFr": (fr.get(s_name_id) or "").strip(),
            "itemIds": s_items,
            "bonusTiersCount": len(bonus_by_pieces),
            "bonusEffectsByPieces": bonus_by_pieces,
        })

    jobs = [
        {
            "id": int(jid),
            "nameEs": (es.get(int(j.get("nameId") or 0)) or "").strip(),
            "nameFr": (fr.get(int(j.get("nameId") or 0)) or "").strip(),
            "iconId": int(j.get("iconId") or 0),
            "hasLegendaryCraft": bool(j.get("hasLegendaryCraft")),
        }
        for jid, j in sorted(raw_jobs.items())
    ]

    coverage_report = {
        "totalItemsLocal": len(items),
        "itemsMissingSpanishName": len(items_missing_es),
        "itemsMissingSpanishNameSample": items_missing_es[:20],
        "itemsMissingType": items_missing_type,
        "itemsWithEffects": items_with_effects,
        "itemsWithRecyclingNuggets": sum(1 for x in items if x.get("recyclingNuggets")),
        "itemsWithDropMonsters": sum(1 for x in items if x.get("dropMonsters")),
        "totalRecipesLocal": len(recipes),
        "itemSetsNonCosmeticCount": len(item_sets),
        "jobsCount": len(jobs),
        "activeLegendaryHuntsCount": len(legendary_hunts),
        "mapsType174Count": len(maps_174),
        "fragmentsType175Count": len(frags_175),
        "upcomingUnpublishedMapsCount": len(upcoming_unpublished_maps),
        "dofusdbFallbackCount": dofusdb_fallback_count,
        "notAvailableLocally": [
            "hdvMarketPrices (capturados por sniffer TCP 5555)",
            "crushingCoefficients (actualizados via extension/JSON con fecha de origen)",
        ],
    }

    payload = {
        "metadata": {
            "version": version_info["version"],
            "buildDate": version_info["buildDate"],
            "unityVersion": unity_version,
            "source": "local_unity_client",
            "extractedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        },
        "coverageReport": coverage_report,
        "items": items,
        "recipes": recipes,
        "legendaryHunts": legendary_hunts,
        "itemSets": item_sets,
        "jobs": jobs,
    }

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False)

    print("[Local Extract] Reporte de cobertura:")
    print(f"  - items totales       : {coverage_report['totalItemsLocal']:,}")
    print(f"  - sin nombre ES       : {coverage_report['itemsMissingSpanishName']}")
    print(f"  - sin tipo            : {coverage_report['itemsMissingType']}")
    print(f"  - items con efectos   : {coverage_report['itemsWithEffects']:,}")
    print(f"  - recetas totales     : {coverage_report['totalRecipesLocal']:,}")
    print(f"  - cacerias activas    : {coverage_report['activeLegendaryHuntsCount']}")
    print(f"  - mapas typeId=174    : {coverage_report['mapsType174Count']} ({coverage_report['upcomingUnpublishedMapsCount']} no publicados/sin caceria)")
    print(f"  - fragmentos 175      : {coverage_report['fragmentsType175Count']}")
    print(f"  - fallback DofusDB    : {coverage_report['dofusdbFallbackCount']}")
    print(f"[Local Extract] Guardado en: {args.out}")


if __name__ == "__main__":
    main()
