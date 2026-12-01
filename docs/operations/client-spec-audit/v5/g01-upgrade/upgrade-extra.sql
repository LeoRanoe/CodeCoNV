-- Records main stores without the v5 Record IDs: a workforce row on the day report and a photo capture with its file.
-- 1-12-2026: and portal shares made with main's own share_to_portal, so the contractor and the client portal hold
-- notifications from before the upgrade (the two client-role scenarios were skipped without them).
do $$
declare
  v_report public.day_reports;
  v_party uuid;
  v_file uuid;
  v_action uuid;
  v_client uuid;
  v_contractor uuid;
begin
  select * into v_report from public.day_reports order by created_at limit 1;
  select id into v_party from public.parties where project_id = v_report.project_id order by created_at limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', v_report.created_by, 'role', 'authenticated')::text, true);
  insert into public.attendance_entries (organization_id, project_id, building_id, day_report_id, party_id, discipline, shift_start, shift_end, headcount, idempotency_key, created_by)
  select v_report.organization_id, v_report.project_id, b.id, v_report.id, v_party, 'Masonry', '07:00', '16:00', 6, 'upgrade:attendance', v_report.created_by
  from public.buildings b where b.project_id = v_report.project_id order by b.created_at limit 1;
  -- Files are written by the server (service role), as the upload route does.
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  insert into public.files (organization_id, project_id, building_id, original_name, mime_type, size_bytes, status, category, created_by)
  select v_report.organization_id, v_report.project_id, b.id, 'upgrade-photo.jpg', 'image/jpeg', 1024, 'pending', 'photo', v_report.created_by
  from public.buildings b where b.project_id = v_report.project_id order by b.created_at limit 1 returning id into v_file;
  insert into public.visual_captures (organization_id, project_id, building_id, file_id, title, location_label, created_by)
  select v_report.organization_id, v_report.project_id, b.id, v_file, 'Upgrade photo', 'Block A', v_report.created_by
  from public.buildings b where b.project_id = v_report.project_id order by b.created_at limit 1;
  -- Portal shares by the supervisor through main's share_to_portal: one to the contractor, one to the client party.
  perform set_config('request.jwt.claims', json_build_object('sub', v_report.created_by, 'role', 'authenticated')::text, true);
  select id into v_action from public.actions where project_id = v_report.project_id order by created_at limit 1;
  select id into v_client from public.parties where project_id = v_report.project_id and party_type = 'client' order by created_at limit 1;
  select id into v_contractor from public.parties where project_id = v_report.project_id and party_type = 'contractor' order by created_at limit 1;
  perform public.share_to_portal(v_report.project_id, 'contractor', v_contractor, 'action', v_action, 'Upgrade share to the contractor', 'Made before the upgrade.',
    'implement', 'normal', now() + interval '3 days', '{}'::uuid[], null);
  if v_client is not null then
    perform public.share_to_portal(v_report.project_id, 'client', v_client, 'action', v_action, 'Upgrade share to the client', 'Made before the upgrade.',
      'review', 'normal', now() + interval '3 days', '{}'::uuid[], null);
  end if;
end $$;
