"""NP-HAWK-OP-DASHBOARD-012 v1.1 · validasi file .xlsx Download Excel PNL Summary (dipanggil dari op-pnl-excel-download.e2e.js).
Membaca workbook dengan openpyxl + isi ZIP mentah, mencetak JSON ringkasan ke stdout.
Pemakaian: python3 -I op-pnl-excel-validate.py <file.xlsx> [<file.xlsx> ...]"""
import json
import sys
import zipfile

import openpyxl


def summary(path):
    out = {"file": path}
    with zipfile.ZipFile(path) as z:
        out["zip_ok"] = z.testzip() is None
        names = z.namelist()
        out["parts"] = sorted(names)
        raw = "".join(z.read(n).decode("utf-8", "replace") for n in names if n.endswith(".xml") or n.endswith(".rels"))
        out["has_formula"] = "<f>" in raw or "<f " in raw
        out["has_external"] = any("externalLink" in n for n in names) or "TargetMode=\"External\"" in raw
        out["has_macro"] = any(n.lower().endswith(".bin") or "vba" in n.lower() for n in names)
        out["hidden_markup"] = 'hidden="1"' in z.read("xl/worksheets/sheet1.xml").decode() or 'state="hidden"' in z.read("xl/workbook.xml").decode()
    wb = openpyxl.load_workbook(path)
    out["sheets"] = wb.sheetnames
    out["sheet_states"] = [ws.sheet_state for ws in wb.worksheets]
    ws = wb.worksheets[0]
    out["freeze"] = ws.freeze_panes
    out["max_col"] = ws.max_column
    out["meta"] = [ws.cell(r, 1).value for r in range(1, 6)]
    out["meta_style"] = {"a1_bold": ws["A1"].font.b, "a1_color": ws["A1"].font.color.rgb if ws["A1"].font.color else None, "a2_bold": ws["A2"].font.b}
    out["header"] = [ws.cell(6, c).value for c in range(1, ws.max_column + 1)]
    out["header_style"] = {"fill": ws["A6"].fill.fgColor.rgb, "font": ws["A6"].font.color.rgb if ws["A6"].font.color else None, "bold": ws["A6"].font.b, "wrap": ws["E6"].alignment.wrap_text}
    rows, r = [], 7
    while ws.cell(r, 1).value not in (None, ""):
        cells = [ws.cell(r, c) for c in range(1, 22)]
        rows.append({"r": r, "values": [c.value for c in cells], "types": [c.data_type for c in cells], "fmt": [c.number_format for c in cells],
                     "fill": [c.fill.fgColor.rgb if c.fill and c.fill.fill_type == "solid" else None for c in cells], "bold": [bool(c.font.b) for c in cells],
                     "align": [c.alignment.horizontal for c in cells]})
        r += 1
    out["rows"] = rows
    notes = []
    r += 1
    while ws.cell(r, 1).value not in (None, ""):
        notes.append(ws.cell(r, 1).value)
        r += 1
    out["notes"] = notes
    out["widths"] = {k: ws.column_dimensions[k].width for k in ("A", "B", "C", "T", "U")}
    out["hidden_cols"] = [k for k, d in ws.column_dimensions.items() if d.hidden]
    out["hidden_rows"] = [k for k, d in ws.row_dimensions.items() if d.hidden]
    out["merged"] = [str(m) for m in ws.merged_cells.ranges]
    return out


print(json.dumps([summary(p) for p in sys.argv[1:]], default=str))
