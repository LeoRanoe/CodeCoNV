#!/usr/bin/env bash
# Full gate on the oplevering worktree (v5/oplevering) on the idle integratie stack (56321, app 3290, fake Blob 3631); every browser spec on desktop, tablet and phone (CODECO_E2E_ALL_VIEWPORTS=1).
# Phase A: main fixtures + all browser specs. Phase B: reset + report-v12 seed, integration/schedule tests, report browser specs.
S="${S:?set S to a scratch folder}"
W=/d/CodeCoNV-oplevering
LOG="$S/gate.log"
: > "$LOG"
step() { echo "== $(date +%H:%M:%S) $1" >> "$LOG"; }
waitauth() { ok=0; for i in $(seq 1 60); do if [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:56321/auth/v1/health)" = "200" ]; then ok=$((ok+1)); [ $ok -ge 2 ] && break; else ok=0; fi; sleep 5; done; sleep 10; }
stopserve() { powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3290,3631 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id \$_.OwningProcess -Force }"; sleep 2; }
export CODECO_E2E_ALL_VIEWPORTS=1
export REPORT_CONVERTER_URL=http://127.0.0.1:3413  # the G04 PDF regression and A1-A17 use the real converter
export PATH="/c/Program Files/Docker/Docker/resources/bin:$PATH"
cd "$W" || exit 1
echo "commit $(git rev-parse HEAD) dirty outside docs=$(git status --porcelain | grep -v '^??' | grep -v ' docs/' | wc -l) (docs: $(git status --porcelain | grep -v '^??' | grep -c ' docs/'))" >> "$LOG"
API=$(npx --yes supabase@2.109.1 status -o env 2>/dev/null | grep -E '^API_URL=' | cut -d= -f2- | tr -d '"')
case "$API" in http://127.0.0.1:56321*) ;; *) echo "refusing: not the integratie stack ($API)" >> "$LOG"; exit 1;; esac
stopserve

cd "$W/apps/web"
step "lint";        npm run lint > "$S/gate-lint.log" 2>&1;        echo "exit=$?" >> "$LOG"
step "test:design"; npm run test:design > "$S/gate-design.log" 2>&1; echo "exit=$?" >> "$LOG"; grep -E "^ℹ (pass|fail)" "$S/gate-design.log" >> "$LOG"
step "tsc";         npx tsc --noEmit > "$S/gate-tsc.log" 2>&1;      echo "exit=$?" >> "$LOG"
step "npm test (build + unit)"; npm test > "$S/gate-unit.log" 2>&1; echo "exit=$?" >> "$LOG"; grep -E "^ℹ (tests|pass|fail)" "$S/gate-unit.log" >> "$LOG"

cd "$W"
step "db reset (clean install)"; npx --yes supabase@2.109.1 db reset > "$S/gate-reset.log" 2>&1; echo "exit=$?" >> "$LOG"
step "db lint";  npx --yes supabase@2.109.1 db lint --local --level error > "$S/gate-dblint.log" 2>&1; echo "exit=$?" >> "$LOG"; tail -1 "$S/gate-dblint.log" >> "$LOG"
step "pgTAP";    npx --yes supabase@2.109.1 test db > "$S/gate-pgtap.log" 2>&1; echo "exit=$?" >> "$LOG"; grep -E "^Files=|^Result|Failed|not ok" "$S/gate-pgtap.log" | head -20 >> "$LOG"

step "seed main fixtures"
waitauth
eval "$(npx --yes supabase@2.109.1 status -o env 2>/dev/null | grep -E '^(API_URL|PUBLISHABLE_KEY|SECRET_KEY)=')"
cd "$W/apps/web"
export CODECO_E2E_SUPABASE_URL="$API_URL" CODECO_E2E_PUBLISHABLE_KEY="$PUBLISHABLE_KEY" CODECO_E2E_SECRET_KEY="$SECRET_KEY"
CODECO_E2E_DEMO_DATA=0 node tests/e2e/seed-local-fixtures.mjs > "$S/seed-env.txt" 2>&1; echo "fixtures exit=$?" >> "$LOG"
CODECO_E2E_DEMO_DATA=0 node tests/e2e/seed-ui-demo-data.mjs > "$S/seed-demo.log" 2>&1; echo "demo exit=$?" >> "$LOG"
node tests/e2e/fake-blob/make-fixtures.mjs D:/CodeCoNV-oplevering/tmp/e2e-media > "$S/fixtures-env.txt" 2>&1; echo "media exit=$?" >> "$LOG"

step "serve (build + start on 3290, fake Blob 3631)"
bash "$S/op-serve.sh" > "$S/server.log" 2>&1 &
for i in $(seq 1 120); do [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3290/)" = "200" ] && break; sleep 5; done
echo "app http=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3290/)" >> "$LOG"

CI_SPECS="form-field-stacking dictation controlled-document two-party-signature inspection-workflow dialogs role-views mobile-forms field-readiness layout-hygiene offline-account-isolation offline-app offline-create-and-sync offline-records responsive-audit responsive-workspace viewport-walk sheet-forms spec-registers works-completed-focus rapid-verify-values word-17-journeys project-information-disciplines inspection-notification visual-walkthrough launch-units rapid-verify-delayed notification-destinations records-folders portal-preview popup-stacking"
step "browser: CI selection (all viewports)"
bash "$S/op-e2e.sh" "$S/gate-e2e-ci.log" $CI_SPECS --workers=1
tail -4 "$S/gate-e2e-ci.log" >> "$LOG"

EXTRA="contractor-submission v5-technical-prompts v5-delivery-po v5-location-block v5-location-area v5-photo-record v5-scheduled-report v5-rapid-verify v5-report-builder v5-change-order-approval v5-workforce-incident v5-link-first compliance-viewer period-report portal-submenus form-autosave camera-capture photo-formats ui-stability-audit v5-signoff-location rapid-verify-boq-and-roles v5-state-proofs v5-report-record-links v5-report-single-record v5-mockup-captures"
step "browser: v5 and required extra specs"
sleep 300  # the local sign-in limit (20 per 5 minutes)
mkdir -p "$W/docs/operations/client-spec-audit/v5-mockup-captures"; rm -f "$W/docs/operations/client-spec-audit/v5-mockup-captures/"*
CODECO_E2E_CAPTURE_DIR="$W/docs/operations/client-spec-audit/v5-mockup-captures" bash "$S/op-e2e.sh" "$S/gate-e2e-extra.log" $EXTRA --workers=1
tail -4 "$S/gate-e2e-extra.log" >> "$LOG"

OTHER="a11y-audit action-center-tabs action-without-assignee audit-sweep audit-walk close-verify-approve-dialog day-overview-export delay-report-evidence double-submit field-note-signing first-load form-evidence-formats help-layer issue-card-decision-dialog issue-return-for-correction login-a11y media-and-sharing media-desktop-upload niche-hardening overview-counts overview-metrics-tablet records-no-flicker reflow-320 register-touch-targets requirements-final session-revoked tap-targets time-field ui-audit-screenshots ux-walk v5-companies-templates-compliance v5-visual-evidence works-ongoing-one-field"
step "browser: every other spec file (full suite)"
sleep 300  # the local sign-in limit
bash "$S/op-e2e.sh" "$S/gate-e2e-other.log" $OTHER --workers=1
tail -4 "$S/gate-e2e-other.log" >> "$LOG"

# One day report per project per day: each viewport gets its own fresh database for the day-report journey.
for P in desktop-office tablet-field mobile-field; do
  step "browser: day-report-lifecycle on $P (fresh database)"
  cd "$W"; rc=1; for try in 1 2 3; do npx --yes supabase@2.109.1 db reset > "$S/gate-reset-day-$P.log" 2>&1 && { rc=0; break; }; echo "reset try $try failed: $(grep -m1 error "$S/gate-reset-day-$P.log")" >> "$LOG"; sleep 30; done; echo "reset exit=$rc" >> "$LOG"
  waitauth
  cd "$W/apps/web"
  CODECO_E2E_DEMO_DATA=0 node tests/e2e/seed-local-fixtures.mjs > "$S/seed-env.txt" 2>&1; echo "fixtures exit=$?" >> "$LOG"
  CODECO_E2E_DEMO_DATA=0 node tests/e2e/seed-ui-demo-data.mjs > "$S/seed-demo.log" 2>&1
  sleep 120  # the local sign-in limit
  bash "$S/op-e2e.sh" "$S/gate-e2e-day-$P.log" day-report-lifecycle --workers=1 --project=$P
  tail -3 "$S/gate-e2e-day-$P.log" >> "$LOG"
done

step "phase B: reset + report-v12 seed"
cd "$W"; rc=1; for try in 1 2 3; do npx --yes supabase@2.109.1 db reset > "$S/gate-reset2.log" 2>&1 && { rc=0; break; }; echo "reset try $try failed: $(grep -m1 -i "error\|not ready" "$S/gate-reset2.log")" >> "$LOG"; sleep 30; done; echo "exit=$rc" >> "$LOG"
waitauth
cd "$W/apps/web"
REPORT_SEED_OUT="$S/report-seed.json" node tests/fixtures/report-v12/seed-db.mjs > "$S/report-seed.log" 2>&1; echo "report seed exit=$?" >> "$LOG"
step "report integration + storage/portal tests"
REPORT_SEED=$S/report-seed.json REPORT_DB_CONTAINER=supabase_db_CodeCoNV-integratie timeout 500 node --test --test-concurrency=1 tests/report-v12-integration.test.mjs tests/report-v12-storage-portal.test.mjs > "$S/gate-int.log" 2>&1; echo "exit=$?" >> "$LOG"
grep -E "^ℹ (tests|pass|fail)" "$S/gate-int.log" >> "$LOG"
step "report schedule test (converter down, retry, outbox)"
REPORT_OUTBOX_DIR=D:/CodeCoNV-oplevering/tmp/report-outbox REPORT_SEED=$S/report-seed.json REPORT_DB_CONTAINER=supabase_db_CodeCoNV-integratie REPORT_APP_URL=http://127.0.0.1:3290 REPORT_CONVERTER_CONTAINER=codeco-rapport-converter-segoe NET_AUDIT_LOG=$S/net-audit.jsonl timeout 500 node --test tests/report-v12-schedule.test.mjs > "$S/gate-schedule.log" 2>&1; echo "exit=$?" >> "$LOG"
grep -E "^ℹ (tests|pass|fail)" "$S/gate-schedule.log" >> "$LOG"
step "browser: report specs (report seed accounts)"
sleep 120
REPORT_ACCOUNT=1 bash "$S/op-e2e.sh" "$S/gate-e2e-report.log" report-templates-v12 v5-report-offline --workers=1 --project=desktop-office --project=tablet-field --project=mobile-field
tail -4 "$S/gate-e2e-report.log" >> "$LOG"
step "done"
