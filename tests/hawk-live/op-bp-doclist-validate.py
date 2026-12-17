"""NP-HAWK-OP-DASHBOARD-013 · validasi file .xlsx Download Excel LIST OF BUSINESS PROCESS & GOVERNANCE.
Dipanggil dari op-bp-doclist.e2e.js. Membaca workbook dengan openpyxl + isi ZIP mentah, mencetak JSON ke stdout.
Pemakaian: python3 -I op-bp-doclist-validate.py <file.xlsx> [...]"""
import json
import sys
import zipfile

import openpyxl


def summary(path):
    out = {"file": path}
    with zipfile.ZipFile(path) as z:
        out["zip_ok"] = z.testzip() is None
        names = z.namelist()
        raw = "".join(z.read(n).decode("utf-8", "replace") for n in names if n.endswith(".xml") or n.endswith(".rels"))
        out["has_formula"] = "<f>" in raw or "<f " in raw
        out["has_external"] = any("externalLink" in n for n in names) or 'TargetMode="External"' in raw
        out["has_macro"] = any(n.lower().endswith(".bin") or "vba" in n.lower() for n in names)
        out["hidden_markup"] = 'hidden="1"' in z.read("xl/worksheets/sheet1.xml").decode() or 'state="hidden"' in z.read("xl/workbook.xml").decode()
        out["sheet_xml_quote"] = z.read("xl/styles.xml").decode().count('quotePrefix="1"')
    wb = openpyxl.load_workbook(path)
    out["sheets"] = wb.sheetnames
    ws = wb.worksheets[0]
    out["freeze"] = ws.freeze_panes
    out["max_col"] = ws.max_column
    out["meta"] = [ws.cell(r, 1).value for r in range(1, 6)]
    out["meta_style"] = {"a1_bold": ws["A1"].font.b, "a1_color": ws["A1"].font.color.rgb if ws["A1"].font.color else None, "a2_bold": ws["A2"].font.b}
    out["header"] = [ws.cell(6, c).value for c in range(1, ws.max_column + 1)]
    out["header_style"] = {"fill": ws["A6"].fill.fgColor.rgb, "font": ws["A6"].font.color.rgb if ws["A6"].font.color else None, "bold": ws["A6"].font.b, "wrap": ws["B6"].alignment.wrap_text}
    rows, r = [], 7
    while ws.cell(r, 1).value not in (None, ""):
        cells = [ws.cell(r, c) for c in range(1, 7)]
        rows.append({"r": r, "values": [c.value.strftime("%Y-%m-%d") if hasattr(c.value, "strftime") else c.value for c in cells],
                     "types": [c.data_type for c in cells], "is_date": [bool(c.is_date) for c in cells], "fmt": [c.number_format for c in cells],
                     "fill": [c.fill.fgColor.rgb if c.fill and c.fill.fill_type == "solid" else None for c in cells],
                     "color": [c.font.color.rgb if c.font and c.font.color else None for c in cells],
                     "align": [c.alignment.horizontal for c in cells], "border": bool(cells[0].border.left.style),
                     "quote": [bool(c.quotePrefix) for c in cells]})
        r += 1
    out["rows"] = rows
    out["after"] = [ws.cell(r + i, 1).value for i in range(0, 3)]
    out["widths"] = {k: ws.column_dimensions[k].width for k in "ABCDEF"}
    out["hidden_cols"] = [k for k, d in ws.column_dimensions.items() if d.hidden]
    out["hidden_rows"] = [k for k, d in ws.row_dimensions.items() if d.hidden]
    return out


print(json.dumps([summary(p) for p in sys.argv[1:]], default=str))
