"""NP-HAWK-OP-BISNIS-PROSES-003 · validasi file .xlsx hasil Export (dipanggil dari op-bisnis-proses-export.e2e.js).
Membaca workbook dengan openpyxl dan isi ZIP mentah (chart), mencetak JSON ringkasan ke stdout.
Pemakaian: python3 -I op-bisnis-proses-export-validate.py <file.xlsx> [<file.xlsx> ...]"""
import json
import sys
import zipfile

import openpyxl


def summary(path):
    out = {"file": path}
    with zipfile.ZipFile(path) as z:
        bad = z.testzip()
        names = z.namelist()
        out["zip_ok"] = bad is None
        out["charts"] = sorted(n for n in names if n.startswith("xl/charts/chart"))
        out["chart_types"] = []
        for n in out["charts"]:
            x = z.read(n).decode("utf-8")
            out["chart_types"].append("doughnut" if "<c:doughnutChart>" in x else "bar" if "<c:barChart>" in x else "?")
            out.setdefault("chart_colors", []).append(sorted(set(p.split('"')[0] for p in x.split('srgbClr val="')[1:])))
    wb = openpyxl.load_workbook(path)
    out["sheets"] = wb.sheetnames
    data = {}
    for ws in wb.worksheets:
        rows = []
        for row in ws.iter_rows():
            cells = []
            for c in row:
                v = c.value
                if hasattr(v, "isoformat"):
                    v = v.isoformat()[:10]
                cells.append({"v": v, "fmt": c.number_format, "qp": bool(c.quotePrefix), "wrap": bool(c.alignment and c.alignment.wrap_text)})
            rows.append(cells)
        data[ws.title] = {"rows": rows, "filter": ws.auto_filter.ref, "freeze": ws.freeze_panes,
                          "widths": {k: round(v.width, 1) for k, v in ws.column_dimensions.items() if v.width}}
    out["data"] = data
    return out


if __name__ == "__main__":
    print(json.dumps([summary(p) for p in sys.argv[1:]], default=str))
