#!/usr/bin/env bash
# Jalankan semua uji hawk-live (butuh: python3 -m http.server 8811 dari root repo)
cd "$(dirname "$0")/../.." || exit 1
export BASE=${BASE:-http://localhost:8811/hawk-live/}
rc=0
for t in model.test.js design-lock.test.js $(ls tests/hawk-live | grep -E '^hrd-.*\.test\.js$') browser.e2e.js ops-w1.e2e.js ops-w2.e2e.js ops-w3.e2e.js ops-w4.e2e.js ops-warehouse.e2e.js ops-a02.e2e.js ops-single-entry.e2e.js ops-cases.e2e.js ops-dashlib.e2e.js ops-strategic.e2e.js ops-workorders.e2e.js role-switcher.e2e.js fase2.e2e.js budget2027.e2e.js portal-dx.e2e.js mobile.e2e.js i18n.e2e.js kol-export.e2e.js social-export.e2e.js social-date-range.e2e.js op-rooms-export.e2e.js op-revenue-category.e2e.js op-hide-dashboards.e2e.js op-rename-operational-control.e2e.js op-customer-review-scorecard.e2e.js op-capacity-table-headers.e2e.js op-process-governance-kpi.e2e.js op-hide-customer-satisfaction.e2e.js op-complaint-source.e2e.js op-waste-contribution.e2e.js op-hide-dashboard-strategis.e2e.js op-therapist-workspace-visibility.e2e.js op-room-master.e2e.js op-pnl-data-labels.e2e.js op-pnl-ytd-trend.e2e.js op-pnl-margin.e2e.js op-bisnis-proses-form.e2e.js op-bisnis-proses-diagram02.e2e.js op-bisnis-proses-export.e2e.js op-pnl-summary-table.e2e.js op-pnl-excel-download.e2e.js op-bp-doclist.e2e.js op-daily-revenue.e2e.js op-capacity-summary.e2e.js op-waste-accuracy.e2e.js op-waste-accuracy-trend.e2e.js op-shift-checklist-summary.e2e.js op-shift-execution-rate.e2e.js op-shift-execution-outlet.e2e.js op-shift-execution-trend.e2e.js op-complaint-target.e2e.js op-complaint-guest-name.e2e.js $(ls tests/hawk-live | grep -E '^hrd-.*\.e2e\.js$'); do
  r=$(node tests/hawk-live/$t 2>&1 | tail -1); echo "$t: $r"; [[ "$r" == *" 0 gagal"* ]] || rc=1
done
exit $rc
