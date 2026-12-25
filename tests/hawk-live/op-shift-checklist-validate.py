"""NP-HAWK-OP-DASHBOARD-018 · validator workbook Shift_Checklist_Execution_Summary.xlsx (openpyxl). Output JSON per file."""
import json
import sys
import zipfile

from openpyxl import load_workbook


def info(path):
    wb = load_workbook(path)
    ws = wb.worksheets[0]
    head = [ws.cell(6, c).value for c in range(1, ws.max_column + 1)]
    h1 = ws.cell(6, 1)
    rows = []
    for r in range(7, ws.max_row + 1):
        cells = [ws.cell(r, c) for c in range(1, 6)]
        rows.append({
            'v': [c.value.isoformat()[:10] if hasattr(c.value, 'isoformat') else c.value for c in cells],
            'type': [c.data_type for c in cells],
            'fmt': [c.number_format for c in cells],
            'isDate': cells[0].is_date,
        })
    with zipfile.ZipFile(path) as z:
        xml = ''.join(z.read(n).decode('utf8', 'ignore') for n in z.namelist() if n.endswith('.xml'))
    return {
        'sheets': wb.sheetnames,
        'maxCol': ws.max_column,
        'head': head,
        'headFill': (h1.fill.fgColor.rgb or '')[-6:],
        'headFont': (h1.font.color.rgb or '')[-6:] if h1.font.color is not None else '',
        'headBold': bool(h1.font.b),
        'freeze': ws.freeze_panes,
        'rows': rows,
        'title': [ws.cell(r, 1).value for r in range(1, 6)],
        'formulas': '<f>' in xml or '<f ' in xml,
        'hiddenCols': any(d.hidden for d in ws.column_dimensions.values()),
        'hiddenSheets': any(s.sheet_state != 'visible' for s in wb.worksheets),
        'grandTotal': any(isinstance(c.value, str) and 'total' in c.value.lower() for row in ws.iter_rows(min_row=6) for c in row),
    }


print(json.dumps({p: info(p) for p in sys.argv[1:]}))
