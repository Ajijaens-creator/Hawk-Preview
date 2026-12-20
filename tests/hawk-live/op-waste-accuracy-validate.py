"""NP-HAWK-OP-DASHBOARD-016 · validasi file .xlsx Download Excel Waste & Accuracy (Tracking Waste / Accuracy Stock Opname).
Dipanggil dari op-waste-accuracy.e2e.js. Membaca workbook dengan openpyxl + isi ZIP mentah, mencetak JSON ke stdout.
Pemakaian: python3 -I op-waste-accuracy-validate.py <file.xlsx> [...]"""
import json
import sys
import zipfile

import openpyxl
from openpyxl.utils import get_column_letter


def summary(path):
    out = {"file": path}
    with zipfile.ZipFile(path) as z:
        out["zip_ok"] = z.testzip() is None
        names = z.namelist()
        raw = "".join(z.read(n).decode("utf-8", "replace") for n in names if n.endswith(".xml") or n.endswith(".rels"))
        out["has_formula"] = "<f>" in raw or "<f " in raw
        out["has_external"] = any("externalLink" in n for n in names) or 'TargetMode="External"' in raw
        out["has_macro"] = any(n.lower().endswith(".bin") or "vba" in n.lower() for n in names)
    wb = openpyxl.load_workbook(path)
    out["sheets"] = wb.sheetnames
    ws = wb.worksheets[0]
    out["hidden_sheets"] = [s.title for s in wb.worksheets if s.sheet_state != "visible"]
    out["freeze"] = ws.freeze_panes
    out["max_col"] = ws.max_column
    n = ws.max_column
    out["meta"] = [ws.cell(r, 1).value for r in range(1, 6)]
    out["a1_bold"] = ws["A1"].font.b
    out["a2_bold"] = ws["A2"].font.b
    out["header"] = [ws.cell(6, c).value for c in range(1, n + 1)]
    out["header_style"] = {"fill": ws["A6"].fill.fgColor.rgb, "bold": ws["A6"].font.b, "color": ws["A6"].font.color.rgb if ws["A6"].font.color else None}
    out["widths"] = [ws.column_dimensions[get_column_letter(c)].width for c in range(1, n + 1)]
    out["hidden_cols"] = [get_column_letter(c) for c in range(1, n + 1) if ws.column_dimensions[get_column_letter(c)].hidden]
    rows, r = [], 7
    while ws.cell(r, 1).value not in (None, ""):
        cells = [ws.cell(r, c) for c in range(1, n + 1)]
        rows.append({"values": [c.value.strftime("%Y-%m-%d") if hasattr(c.value, "strftime") else c.value for c in cells],
                     "types": [c.data_type for c in cells], "is_date": [bool(c.is_date) for c in cells],
                     "fmt": [c.number_format for c in cells], "bold": [bool(c.font.b) for c in cells],
                     "color": [c.font.color.rgb if c.font and c.font.color else None for c in cells],
                     "align": [c.alignment.horizontal for c in cells], "quote": [bool(c.quotePrefix) for c in cells],
                     "fill": [c.fill.fgColor.rgb if c.fill and c.fill.fill_type == "solid" else None for c in cells],
                     "border": bool(cells[0].border.left.style)})
        r += 1
    out["rows"] = rows
    out["after_last"] = [ws.cell(r + k, 1).value for k in range(0, 3)]
    return out


print(json.dumps([summary(p) for p in sys.argv[1:]], default=str))
