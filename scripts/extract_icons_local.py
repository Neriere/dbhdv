#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Extractor local de iconos 1x en formato WebP desde Dofus Unity (3.8+).
Lee StreamingAssets/Content/Picto/Items/item_assets_1x.bundle mediante UnityPy
y genera archivos {iconId}.webp junto con local_assets/icons/manifest.json.
"""
import argparse
import json
import os
import re
import sys
import time
import warnings

warnings.filterwarnings("ignore")

DEFAULT_DOFUS_DIR = os.environ.get(
    "DOFUS_INSTALL_DIR",
    r"C:\Users\diego\AppData\Local\Ankama\Games\dofus",
)
DEFAULT_OUT_DIR = os.path.join("local_assets", "icons", "items")
DEFAULT_MANIFEST = os.path.join("local_assets", "icons", "manifest.json")


def read_game_version(streaming_assets_dir):
    version_path = os.path.join(streaming_assets_dir, "version")
    if not os.path.exists(version_path):
        return "unknown"
    with open(version_path, "r", encoding="utf-8", errors="replace") as f:
        for line in f:
            line = line.strip()
            if line.startswith("Version="):
                return line.split("=", 1)[1].strip()
    return "unknown"


def detect_unity_version(dofus_data_dir):
    ggm_path = os.path.join(dofus_data_dir, "globalgamemanagers")
    if os.path.exists(ggm_path):
        with open(ggm_path, "rb") as f:
            head = f.read(512)
        m = re.search(rb"(\d{4}\.\d+\.\d+[a-z]\d+)", head)
        if m:
            return m.group(1).decode("ascii")
    return "6000.3.16f1"


def main():
    parser = argparse.ArgumentParser(description="Extractor local de iconos 1x WebP (Dofus Unity)")
    parser.add_argument("--dofus-dir", default=DEFAULT_DOFUS_DIR)
    parser.add_argument("--out-dir", default=DEFAULT_OUT_DIR)
    parser.add_argument("--manifest", default=DEFAULT_MANIFEST)
    parser.add_argument("--quality", type=int, default=85)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    dofus_data_dir = os.path.join(args.dofus_dir, "Dofus_Data")
    streaming_assets = os.path.join(dofus_data_dir, "StreamingAssets")
    bundle_path = os.path.join(streaming_assets, "Content", "Picto", "Items", "item_assets_1x.bundle")

    if not os.path.isfile(bundle_path):
        print(f"[ERROR] Bundle de iconos no encontrado: {bundle_path}", file=sys.stderr)
        sys.exit(2)

    try:
        import UnityPy
    except ImportError:
        print("[ERROR] UnityPy no esta instalado. Ejecuta: pip install UnityPy", file=sys.stderr)
        sys.exit(3)

    version = read_game_version(streaming_assets)
    unity_version = detect_unity_version(dofus_data_dir)
    UnityPy.config.FALLBACK_UNITY_VERSION = unity_version

    os.makedirs(args.out_dir, exist_ok=True)
    os.makedirs(os.path.dirname(os.path.abspath(args.manifest)), exist_ok=True)

    t0 = time.time()
    print(f"[Icons Extract] Cliente Dofus {version} (Unity {unity_version})")
    env = UnityPy.load(bundle_path)

    extracted = 0
    skipped = 0
    failed = 0
    total_bytes = 0
    seen_names = set()

    for obj in env.objects:
        if obj.type.name != "Sprite":
            continue
        sp = obj.read()
        name = str(getattr(sp, "m_Name", "") or "").strip()
        if not name or not name.isdigit() or name in seen_names:
            continue
        seen_names.add(name)

        out_path = os.path.join(args.out_dir, f"{name}.webp")
        if not args.force and os.path.isfile(out_path) and os.path.getsize(out_path) > 0:
            skipped += 1
            total_bytes += os.path.getsize(out_path)
            continue

        try:
            img = sp.image
            img.save(out_path, format="WEBP", quality=args.quality, method=4)
            total_bytes += os.path.getsize(out_path)
            extracted += 1
        except Exception as err:
            failed += 1
            if failed <= 5:
                print(f"[Icons Extract] Error exportando sprite {name}: {err}", file=sys.stderr)

    elapsed = time.time() - t0
    total_count = extracted + skipped
    total_mb = round(total_bytes / (1024 * 1024), 2)

    manifest = {
        "version": version,
        "unityVersion": unity_version,
        "resolution": "1x",
        "format": "webp",
        "quality": args.quality,
        "count": total_count,
        "failed": failed,
        "totalBytes": total_bytes,
        "totalMB": total_mb,
        "extractedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
    }
    with open(args.manifest, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

    print(
        f"[Icons Extract] Completado en {elapsed:.1f}s | "
        f"extraidos={extracted}, omitidos={skipped}, fallidos={failed}, "
        f"total={total_count}, peso={total_mb:.2f} MB"
    )
    print(f"[Icons Extract] Manifest: {args.manifest}")

    if failed > 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
