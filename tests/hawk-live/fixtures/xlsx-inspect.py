"""NP F7-NV04 v1.2 · baca file .xlsx dengan openpyxl (parser independen) dan cetak ringkasan JSON untuk uji e2e."""
import json, sys
import openpyxl

wb = openpyxl.load_workbook(sys.argv[1])
out = {"sheets": wb.sheetnames, "data": {}}
for ws in wb.worksheets:
    rows = [[c.value for c in r] for r in ws.iter_rows()]
    fmts = {}
    for r in ws.iter_rows():
        for c in r:
            if isinstance(c.value, (int, float)) and c.number_format != "General":
                fmts[c.number_format] = fmts.get(c.number_format, 0) + 1
    hdr = None
    for i, r in enumerate(ws.iter_rows(), start=1):
        if r[0].value == "No.":
            hdr = {"row": i, "fill": r[0].fill.fgColor.rgb, "font": r[0].font.color.rgb if r[0].font.color else None, "bold": r[0].font.b}
            break
    out["data"][ws.title] = {
        "rows": rows, "freeze": ws.freeze_panes, "filter": ws.auto_filter.ref, "fmts": fmts, "hdr": hdr,
        "idType": [type(ws.cell(row=hdr["row"] + 1, column=2).value).__name__, ws.cell(row=hdr["row"] + 1, column=2).number_format] if hdr else None,
        "formulas": sum(1 for r in ws.iter_rows() for c in r if c.data_type == "f"),
    }
print(json.dumps(out, default=str))
