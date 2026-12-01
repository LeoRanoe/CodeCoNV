#!/usr/bin/env bash
# G01 upgrade: the integratie stack at main's schema (202611250001) with records made by main's own seed scripts,
# then the 32 newer migrations applied on top (migration up), the way a production database is upgraded.
S="${S:?set S to a scratch folder}"
export PATH="/c/Program Files/Docker/Docker/resources/bin:$PATH"
cd /d/CodeCoNV-oplevering || exit 1
eval "$(npx --yes supabase@2.109.1 status -o env 2>/dev/null | grep -E '^(API_URL|PUBLISHABLE_KEY|SECRET_KEY)=')"
case "$API_URL" in http://127.0.0.1:56321*) ;; *) echo "refusing: not the integratie stack"; exit 1;; esac
echo "== reset to main's schema"
npx --yes supabase@2.109.1 db reset --version 202611250001 > "$S/upgrade-reset.log" 2>&1; echo "reset exit=$?"
ok=0; for i in $(seq 1 60); do if [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:56321/auth/v1/health)" = "200" ]; then ok=$((ok+1)); [ $ok -ge 2 ] && break; else ok=0; fi; sleep 5; done; sleep 5
psql() { docker exec -i supabase_db_CodeCoNV-integratie psql -U postgres -At -v ON_ERROR_STOP=1 "$@"; }
echo "schema before: $(psql -c "select max(version) from supabase_migrations.schema_migrations")"
echo "== main's seed scripts (records as main makes them)"
mkdir -p apps/web/tests/e2e/upgrade-main
git show main:apps/web/tests/e2e/seed-local-fixtures.mjs > apps/web/tests/e2e/upgrade-main/seed-local-fixtures.mjs
git show main:apps/web/tests/e2e/seed-ui-demo-data.mjs > apps/web/tests/e2e/upgrade-main/seed-ui-demo-data.mjs
cd apps/web
export CODECO_E2E_SUPABASE_URL="$API_URL" CODECO_E2E_PUBLISHABLE_KEY="$PUBLISHABLE_KEY" CODECO_E2E_SECRET_KEY="$SECRET_KEY"
node tests/e2e/upgrade-main/seed-local-fixtures.mjs > "$S/upgrade-seed-env.txt" 2>&1; echo "main fixtures exit=$?"
CODECO_E2E_DEMO_DATA=1 node tests/e2e/upgrade-main/seed-ui-demo-data.mjs > "$S/upgrade-seed-demo.log" 2>&1; echo "main demo data exit=$?"
rm -rf tests/e2e/upgrade-main
cd /d/CodeCoNV-oplevering
psql < docs/operations/client-spec-audit/v5/g01-upgrade/upgrade-extra.sql && echo "main-era workforce row and photo added"
COUNTS="select json_build_object('findings',(select count(*) from public.findings),'actions',(select count(*) from public.actions),'hse',(select count(*) from public.hse_events),'registers',(select count(*) from public.project_register_entries),'day_reports',(select count(*) from public.day_reports),'attendance',(select count(*) from public.attendance_entries),'files',(select count(*) from public.files),'captures',(select count(*) from public.visual_captures),'users',(select count(*) from auth.users),'notifications',(select count(*) from public.notifications),'portal_shares',(select count(*) from public.portal_shares))"
psql -c "$COUNTS" > "$S/upgrade-before.json"; echo "before: $(cat "$S/upgrade-before.json")"
psql -c "copy (select id, finding_number, title, status from public.findings order by id) to stdout" > "$S/upgrade-findings-before.tsv"
psql -c "copy (select id, action_number, title, status from public.actions order by id) to stdout" > "$S/upgrade-actions-before.tsv"
echo "== migration up (every newer migration)"
npx --yes supabase@2.109.1 migration up --local > "$S/upgrade-up.log" 2>&1; echo "migration up exit=$?"
echo "schema after: $(psql -c "select max(version) from supabase_migrations.schema_migrations")"
psql -c "$COUNTS" > "$S/upgrade-after.json"; echo "after: $(cat "$S/upgrade-after.json")"
psql -c "copy (select id, finding_number, title, status from public.findings order by id) to stdout" > "$S/upgrade-findings-after.tsv"
psql -c "copy (select id, action_number, title, status from public.actions order by id) to stdout" > "$S/upgrade-actions-after.tsv"
cmp -s "$S/upgrade-findings-before.tsv" "$S/upgrade-findings-after.tsv" && echo "findings unchanged: yes" || echo "findings unchanged: NO"
cmp -s "$S/upgrade-actions-before.tsv" "$S/upgrade-actions-after.tsv" && echo "actions unchanged: yes" || echo "actions unchanged: NO"
echo "record ids after upgrade:"
psql -c "select 'day reports with attendance and no WF id: ' || count(*) from public.day_reports r where r.workforce_number is null and exists (select 1 from public.attendance_entries a where a.day_report_id = r.id)"
psql -c "select 'register entries without number: ' || count(*) from public.project_register_entries where entry_number is null"
psql -c "select 'findings without number: ' || count(*) from public.findings where finding_number is null"
psql -c "select 'photos without PH id: ' || count(*) from public.visual_captures where capture_number is null"
psql -c "select 'sample PH: ' || coalesce(min(capture_number), '-') from public.visual_captures"
psql -c "select 'sample WF: ' || coalesce(min(workforce_number), '-') from public.day_reports"
