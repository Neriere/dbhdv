# -*- coding: utf-8 -*-
"""
exporters/html_viewer.py
Generación y apertura de visores HTML locales para almacén e historial de ventas.
"""
import os
import sys
import html as _html
import json
import datetime
import inspect
import subprocess
import urllib.request
from core.config import (
    DEFAULT_API_URL,
    VIEWER_DIR,
    VIEWER_HTML,
    GENERATOR_SCRIPT,
    SALES_VIEWER_HTML,
    SALES_GENERATOR_SCRIPT,
    INVENTORY_OUTPUT,
    SALES_OUTPUT,
    log_sniffer_event,
)

def launch_html_file(file_path):
    abs_path = os.path.abspath(file_path)
    if not os.path.exists(abs_path):
        return False
    try:
        if sys.platform == "win32" and hasattr(os, "startfile"):
            os.startfile(abs_path)
            return True
        import webbrowser
        webbrowser.open(f"file:///{abs_path.replace(os.sep, '/')}")
        return True
    except Exception:
        try:
            import webbrowser
            webbrowser.open(f"file:///{abs_path.replace(os.sep, '/')}")
            return True
        except Exception:
            return False


def ensure_viewer_generator(generator_path, script_name):
    if os.path.exists(generator_path) and os.path.getsize(generator_path) > 1000:
        return True
    print(f"  [Descargando componente interactivo: {script_name}...] ")
    os.makedirs(os.path.dirname(generator_path), exist_ok=True)
    urls = [
        f"https://raw.githubusercontent.com/Neriere/dbhdv/main/sniffer/viewer/{script_name}",
        f"{DEFAULT_API_URL}/api/market/viewer-script?file={script_name}",
    ]
    import urllib.request
    for url in urls:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "DBHDV-Suite/3.6"})
            with urllib.request.urlopen(req, timeout=12) as resp:
                content = resp.read()
                if len(content) > 1000:
                    with open(generator_path, "wb") as f_out:
                        f_out.write(content)
                    print(f"  [OK] {script_name} instalado correctamente.")
                    return True
        except Exception:
            pass
    return False

def _resolve_fallback_captured_at(meta):
    if isinstance(meta, dict):
        ts = meta.get("capturedAt") or meta.get("generatedAt")
        if isinstance(ts, str) and ts.strip():
            return ts.strip()
    if os.path.exists(INVENTORY_OUTPUT):
        try:
            mtime = os.path.getmtime(INVENTORY_OUTPUT)
            return datetime.datetime.fromtimestamp(mtime).strftime("%Y-%m-%d %H:%M:%S")
        except Exception:
            pass
    return datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

def generate_fallback_storage_html(data_dict, output_html_path):
    os.makedirs(os.path.dirname(output_html_path), exist_ok=True)
    items_list = data_dict.get("items", []) if isinstance(data_dict, dict) else (data_dict if isinstance(data_dict, list) else [])
    meta = data_dict.get("metadata", {}) if isinstance(data_dict, dict) else {}
    captured_at = _resolve_fallback_captured_at(meta)
    total_slots = len(items_list)
    total_units = sum(it.get("quantity", 1) for it in items_list)
    unique_items = len(set(it.get("itemId", 0) for it in items_list))
    items_json = json.dumps(items_list, ensure_ascii=False).replace("</", "<\\/")
    captured_at_json = json.dumps(captured_at, ensure_ascii=False).replace("</", "<\\/")

    html = f"""<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>DBHDV | Visor de Almacén - Dofus Unity</title>
  <style>
    :root {{
      --bg-main: #0c0e14;
      --bg-surface: #13161e;
      --bg-card: #1b1f2b;
      --bg-card-hover: #232938;
      --bg-input: #0a0c11;
      --border-subtle: #282f40;
      --border-normal: #3d465c;
      --c-abyss: #0b0d13;
      --c-deep: #0c2939;
      --c-accent: #00bbff;
      --c-bright: #5ce1ff;
      --c-ink-on-accent: #090b10;
      --c-tint: rgba(0, 187, 255, 0.16);
      --c-plane-1: rgba(0, 187, 255, 0.22);
      --c-plane-2: rgba(0, 187, 255, 0.10);
      --profit: #34d399;
      --profit-bg: rgba(52, 211, 153, 0.12);
      --profit-border: rgba(52, 211, 153, 0.36);
      --loss: #fb7185;
      --loss-bg: rgba(251, 113, 133, 0.12);
      --loss-border: rgba(251, 113, 133, 0.36);
      --text-primary: #ffffff;
      --text-secondary: #dce2ee;
      --text-muted: #9aa6bd;
    }}
    * {{ box-sizing: border-box; margin: 0; padding: 0; border-radius: 0; }}
    body {{
      font-family: 'Bahnschrift', 'Segoe UI', 'Inter', system-ui, -apple-system, sans-serif;
      background: linear-gradient(125deg, var(--c-abyss) 0%, var(--c-deep) 55%, var(--bg-main) 100%);
      background-attachment: fixed;
      color: var(--text-primary);
      min-height: 100vh;
    }}
    .num, .stat-val, .item-id, .age-badge {{
      font-family: 'JetBrains Mono', 'Cascadia Mono', ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
    }}
    .p3r-backdrop {{ position: fixed; inset: 0; pointer-events: none; z-index: 0; overflow: hidden; }}
    .p3r-plane-primary {{ position: absolute; top: 0; right: 0; width: 60vw; height: 100vh; background-color: var(--c-plane-1); clip-path: polygon(30% 0, 100% 0, 100% 100%, 6% 100%); }}
    .p3r-plane-secondary {{ position: absolute; top: 0; right: 0; width: 35vw; height: 100vh; background-color: var(--c-plane-2); clip-path: polygon(45% 0, 100% 0, 100% 100%, 10% 100%); }}
    .p3r-watermark {{ position: absolute; right: -12px; bottom: -14px; font-size: clamp(76px, 11vw, 156px); font-weight: 900; font-style: italic; color: #ffffff; opacity: 0.05; transform: rotate(-8deg); user-select: none; white-space: nowrap; }}
    .top-header {{ position: fixed; top: 0; left: 0; right: 0; height: 52px; z-index: 50; background-color: var(--c-abyss); border-bottom: 2px solid var(--c-accent); display: flex; align-items: center; gap: 12px; padding-right: 16px; }}
    .p3r-brand-block {{ height: 52px; display: flex; align-items: center; gap: 10px; padding: 0 26px 0 16px; background: linear-gradient(95deg, var(--c-deep) 0%, var(--bg-surface) 100%); clip-path: polygon(0 0, 100% 0, calc(100% - 14px) 100%, 0 100%); border-right: 2px solid var(--c-accent); }}
    .top-header-logo {{ width: 28px; height: 28px; background-color: var(--c-accent); border: 1px solid var(--c-bright); box-shadow: 3px 3px 0 #ffffff; transform: skewX(-16deg); display: flex; align-items: center; justify-content: center; color: var(--c-ink-on-accent); font-weight: 900; font-size: 12px; }}
    .top-header-logo > span {{ transform: skewX(16deg); }}
    .top-header-title {{ font-size: 16px; font-weight: 900; letter-spacing: 0.05em; color: #ffffff; }}
    .top-header-title span {{ color: var(--c-bright); }}
    .container {{ position: relative; z-index: 1; max-width: 1400px; margin: 0 auto; padding: 72px 24px 32px; }}
    .module-header {{ display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; margin-bottom: 20px; padding: 14px 18px; background: var(--bg-surface); border: 1px solid var(--border-normal); border-left: 4px solid var(--c-accent); box-shadow: 4px 4px 0 var(--c-tint); }}
    h1 {{ font-size: 1.4rem; font-weight: 800; text-transform: uppercase; color: var(--text-primary); }}
    .meta-line {{ color: var(--text-muted); margin-top: 6px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 0.85rem; }}
    .age-badge {{ display: inline-block; padding: 2px 8px; border: 1px solid var(--border-normal); background: var(--bg-input); color: var(--c-bright); font-size: 0.76rem; font-weight: 700; }}
    .age-badge.stale {{ border-color: var(--loss-border); color: var(--loss); background: var(--loss-bg); }}
    .stats {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; margin-bottom: 20px; }}
    .stat-card {{ background: var(--bg-surface); border: 1px solid var(--border-subtle); border-top: 3px solid var(--c-accent); padding: 16px; }}
    .stat-val {{ font-size: 1.65rem; font-weight: 700; color: var(--text-primary); margin-top: 4px; }}
    .stat-lbl {{ font-size: 0.74rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.06em; font-weight: 700; }}
    .controls {{ display: flex; gap: 12px; margin-bottom: 18px; flex-wrap: wrap; }}
    .search-input {{ flex: 1; min-width: 280px; padding: 10px 14px; background: var(--bg-input); border: 1px solid var(--border-normal); color: var(--text-primary); font-size: 0.95rem; outline: none; }}
    .search-input:focus {{ border-color: var(--c-bright); }}
    .p3r-btn {{ padding: 9px 16px; background: var(--c-accent); border: 1px solid var(--c-bright); color: var(--c-ink-on-accent); font-weight: 800; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.04em; transform: skewX(-12deg); cursor: pointer; box-shadow: 3px 3px 0 var(--c-tint); }}
    .p3r-btn > span {{ display: inline-block; transform: skewX(12deg); }}
    .p3r-btn:hover {{ background: #ffffff; color: #050a18; box-shadow: 3px 3px 0 var(--c-accent); }}
    .table-container {{ background: var(--bg-surface); border: 1px solid var(--border-normal); overflow-x: auto; }}
    table {{ width: 100%; border-collapse: collapse; text-align: left; }}
    th, td {{ padding: 11px 16px; border-bottom: 1px solid var(--border-subtle); }}
    th {{ background: var(--bg-card); color: var(--text-muted); font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; border-bottom: 2px solid var(--c-accent); }}
    tr:hover td {{ background: var(--bg-card-hover); }}
    .badge {{ display: inline-block; padding: 3px 9px; background: var(--profit-bg); border: 1px solid var(--profit-border); color: var(--profit); font-weight: 700; font-size: 0.85rem; }}
    .item-id {{ color: var(--text-muted); font-size: 0.8rem; margin-left: 6px; }}
  </style>
</head>
<body>
  <div class="p3r-backdrop" aria-hidden="true">
    <div class="p3r-plane-primary"></div>
    <div class="p3r-plane-secondary"></div>
    <div class="p3r-watermark">ALMACEN</div>
  </div>
  <header class="top-header">
    <div class="p3r-brand-block">
      <div class="top-header-logo"><span>DB</span></div>
      <div class="top-header-title">DB<span>HDV</span></div>
    </div>
  </header>
  <div class="container">
    <section class="module-header">
      <div>
        <h1>Visor de Almacén Unificado</h1>
        <p class="meta-line">
          <span>Última actualización del listado: <strong style="color:#fff;">{_html.escape(str(captured_at))}</strong></span>
          <span id="captureAgeBadge" class="age-badge"></span>
          <span>DBHDV Suite Unificada</span>
        </p>
      </div>
      <div>
        <button class="p3r-btn" onclick="exportJSON()"><span>Exportar JSON</span></button>
      </div>
    </section>

    <div class="stats">
      <div class="stat-card">
        <div class="stat-lbl">Slots de Almacén</div>
        <div class="stat-val">{total_slots:,}</div>
      </div>
      <div class="stat-card">
        <div class="stat-lbl">Unidades Totales</div>
        <div class="stat-val">{total_units:,}</div>
      </div>
      <div class="stat-card">
        <div class="stat-lbl">Recursos Únicos</div>
        <div class="stat-val">{unique_items:,}</div>
      </div>
    </div>

    <div class="controls">
      <input type="text" id="searchInput" class="search-input" placeholder="Buscar por nombre o ID de objeto..." oninput="renderTable()">
    </div>

    <div class="table-container">
      <table>
        <thead>
          <tr>
            <th style="width: 80px;">#</th>
            <th>Objeto</th>
            <th style="text-align: right; width: 180px;">Cantidad Total</th>
          </tr>
        </thead>
        <tbody id="itemsTable"></tbody>
      </table>
    </div>
  </div>

  <script>
    const allItems = {items_json};
    const CAPTURED_AT_STR = {captured_at_json};

    function escapeHtml(value) {{
      return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }}

    function updateCaptureAge() {{
      const badge = document.getElementById('captureAgeBadge');
      if (!badge || !CAPTURED_AT_STR) return;
      const m = /^(\\d{{4}})-(\\d{{2}})-(\\d{{2}})\\s+(\\d{{2}}):(\\d{{2}}):(\\d{{2}})$/.exec(CAPTURED_AT_STR.trim());
      if (!m) return;
      const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
      const diffMs = Date.now() - dt.getTime();
      if (Number.isNaN(diffMs)) return;
      if (diffMs < 0) {{
        badge.textContent = 'Actualizado recientemente';
        return;
      }}
      const mins = Math.floor(diffMs / 60000);
      const hours = Math.floor(diffMs / 3600000);
      const days = Math.floor(diffMs / 86400000);
      if (mins < 60) {{
        badge.textContent = mins <= 1 ? 'Hace 1 min' : `Hace ${{mins}} min`;
      }} else if (hours < 24) {{
        badge.textContent = hours === 1 ? 'Hace 1 hora' : `Hace ${{hours}} horas`;
      }} else {{
        badge.textContent = days === 1 ? 'Hace 1 día' : `Hace ${{days}} días`;
      }}
      if (days >= 7) {{
        badge.classList.add('stale');
        badge.textContent += ' (desactualizado)';
      }}
    }}

    function renderTable() {{
      const query = document.getElementById('searchInput').value.toLowerCase().trim();
      const filtered = allItems.filter(it => {{
        if (!query) return true;
        const name = (it.name || '').toLowerCase();
        const id = String(it.itemId || '');
        return name.includes(query) || id.includes(query);
      }});

      const tbody = document.getElementById('itemsTable');
      tbody.innerHTML = filtered.map((it, idx) => `
        <tr>
          <td class="num" style="color:var(--text-muted);">${{idx + 1}}</td>
          <td><strong>${{escapeHtml(it.name || '')}}</strong> <span class="item-id">#${{escapeHtml(it.itemId)}}</span></td>
          <td style="text-align: right;"><span class="badge num">x${{Number(it.quantity || 0).toLocaleString()}}</span></td>
        </tr>
      `).join('');
    }}
    function exportJSON() {{
      const blob = new Blob([JSON.stringify(allItems, null, 2)], {{ type: 'application/json' }});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'banco_inventario_exportado.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }}
    updateCaptureAge();
    renderTable();
  </script>
</body>
</html>"""
    with open(output_html_path, "w", encoding="utf-8") as f:
        f.write(html)
    return output_html_path

def open_storage_viewer(data_dict=None):
    if not data_dict and os.path.exists(INVENTORY_OUTPUT):
        try:
            with open(INVENTORY_OUTPUT, "r", encoding="utf-8") as f:
                data_dict = json.load(f)
        except Exception:
            pass

    if not data_dict and not os.path.exists(INVENTORY_OUTPUT):
        print("\n  [Aviso] Aún no se ha capturado el almacén.")
        print("  -> Ejecuta la opción [2] del menú ('Sniffer Almacén Unificado')")
        print("     y abre tu Banco en Dofus Unity para capturar los slots.")
        input("\nPresiona Enter para continuar...")
        return

    print("\n[Visor] Procesando categorías y abriendo dashboard interactivo...")
    try:
        # Asegurar generador visual
        if not os.path.exists(GENERATOR_SCRIPT):
            ensure_viewer_generator(GENERATOR_SCRIPT, "generar_visor_almacen.py")

        if os.path.exists(GENERATOR_SCRIPT):
            import importlib.util
            spec = importlib.util.spec_from_file_location("generar_visor", GENERATOR_SCRIPT)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            if hasattr(mod, "process_and_open_viewer"):
                sig = inspect.signature(mod.process_and_open_viewer)
                if "auto_open" in sig.parameters:
                    res_path = mod.process_and_open_viewer(data_dict, auto_open=False)
                    target_file = res_path if (res_path and os.path.exists(res_path)) else VIEWER_HTML
                    launch_html_file(target_file)
                else:
                    res_path = mod.process_and_open_viewer(data_dict)
                    target_file = res_path if (res_path and os.path.exists(res_path)) else VIEWER_HTML
                print(f"  [OK] Dashboard de almacén abierto en tu navegador: {target_file}")
                input("\nPresiona Enter para continuar...")
                return

        if os.path.exists(VIEWER_HTML):
            launch_html_file(VIEWER_HTML)
            print(f"  [OK] Visor abierto en tu navegador: {VIEWER_HTML}")
        else:
            fallback_file = generate_fallback_storage_html(data_dict, VIEWER_HTML)
            launch_html_file(fallback_file)
            print(f"  [OK] Dashboard de almacén generado y abierto en tu navegador: {fallback_file}")
    except Exception as e:
        print(f"  [Aviso]: Generando dashboard con motor autónomo ({e})...")
        try:
            fallback_file = generate_fallback_storage_html(data_dict, VIEWER_HTML)
            launch_html_file(fallback_file)
            print(f"  [OK] Dashboard de almacén generado y abierto en tu navegador: {fallback_file}")
        except Exception as e2:
            print(f"  [Error]: {e2}")
    input("\nPresiona Enter para continuar...")

def open_sales_viewer(data_dict=None):
    if not data_dict and os.path.exists(SALES_OUTPUT):
        try:
            with open(SALES_OUTPUT, "r", encoding="utf-8") as f:
                data_dict = json.load(f)
        except Exception:
            pass

    if not data_dict and not os.path.exists(SALES_OUTPUT):
        print("\n  [Aviso] Aún no se ha capturado el historial de ventas.")
        print("  -> Ejecuta la opción [3] del menú ('Sniffer Historial de Ventas')")
        print("     y abre la pestaña 'HISTORIAL' en Dofus Unity para capturar las ventas.")
        input("\nPresiona Enter para continuar...")
        return

    print("\n[Visor] Procesando historial de ventas y abriendo dashboard interactivo...")
    try:
        if not os.path.exists(SALES_GENERATOR_SCRIPT):
            ensure_viewer_generator(SALES_GENERATOR_SCRIPT, "generar_visor_historial.py")

        if os.path.exists(SALES_GENERATOR_SCRIPT):
            import importlib.util
            spec = importlib.util.spec_from_file_location("generar_visor_historial", SALES_GENERATOR_SCRIPT)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            if hasattr(mod, "process_and_open_viewer"):
                sig = inspect.signature(mod.process_and_open_viewer)
                if "auto_open" in sig.parameters:
                    res_path = mod.process_and_open_viewer(data_dict, auto_open=False)
                    target_file = res_path if (res_path and os.path.exists(res_path)) else SALES_VIEWER_HTML
                    launch_html_file(target_file)
                else:
                    res_path = mod.process_and_open_viewer(data_dict)
                    target_file = res_path if (res_path and os.path.exists(res_path)) else SALES_VIEWER_HTML
                print(f"  [OK] Dashboard de historial abierto en tu navegador: {target_file}")
                input("\nPresiona Enter para continuar...")
                return

        if os.path.exists(SALES_VIEWER_HTML):
            launch_html_file(SALES_VIEWER_HTML)
            print(f"  [OK] Visor de ventas abierto en tu navegador: {SALES_VIEWER_HTML}")
        else:
            print(f"  [Aviso] No se encontró el archivo del visor en {SALES_VIEWER_HTML}.")
    except Exception as e:
        print(f"  [Error abriendo visor de historial]: {e}")
    input("\nPresiona Enter para continuar...")

