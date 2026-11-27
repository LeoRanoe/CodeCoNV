begin;
set local search_path = extensions, pgtap, public;

set local client_min_messages = warning;
truncate public.organizations, auth.users cascade;
set local client_min_messages = notice;

-- V5-05 · Excel `Materials Delivery` row 5: a purchase order is a project register entry a delivery links to.
select plan(4);

insert into auth.users (id, aud, role, email, created_at, updated_at)
values ('00000000-0000-0000-0000-0000000054a1', 'authenticated', 'authenticated', 'po54@example.test', now(), now());
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000054a1","role":"authenticated"}';
select public.bootstrap_organization('PO Org 54', 'po-org-54', 'Pat Supervisor');
select public.create_project_workspace((select id from public.organizations where slug = 'po-org-54'), 'PO54', 'PO project', 'Paramaribo', 'Client', 'B1', 'Building 1', 'Contractor');

select lives_ok($$select public.create_project_register_entry((select id from public.projects where code = 'PO54'), null, null, 'purchase_order',
  'PO-2026-221 · Suriname Concrete Supply', now(), null, null,
  '{"spec":{"po_number":"PO-2026-221","supplier":"Suriname Concrete Supply","material_group":"Concrete & Precast","material_category":"Ready-mix concrete","material_specification":"C25/30 ready-mix","ordered_quantity":"24","unit":"m³"}}'::jsonb, 'po54-order-1')$$,
  'Supervision enters a purchase order in the project register');
select is((select details #>> '{spec,po_number}' from public.project_register_entries where idempotency_key = 'po54-order-1'), 'PO-2026-221', 'the order keeps its PO number');
select is((select count(*)::integer from public.project_register_entries where register_type = 'purchase_order'), 1, 'one order, also when the screen sends it twice')
  from (select public.create_project_register_entry((select id from public.projects where code = 'PO54'), null, null, 'purchase_order',
    'PO-2026-221 · Suriname Concrete Supply', now(), null, null, '{"spec":{}}'::jsonb, 'po54-order-1')) retry;
select throws_ok($$select public.create_project_register_entry((select id from public.projects where code = 'PO54'), null, null, 'purchase_orders',
  'Wrong type', now(), null, null, '{}'::jsonb, 'po54-wrong-1')$$, '23514', null, 'an unknown register type is still refused');

select * from finish();
rollback;
