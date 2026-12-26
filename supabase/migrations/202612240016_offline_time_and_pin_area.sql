-- Moving a pin on a drawing left the area drawn with it on the old place. The area now moves the same distance in the
-- same step, so a move that waited on a phone (one pin id and one place, unchanged) moves both or nothing, and moving
-- the pin back puts both back. The area stays whole on the page: the pin stops where its area meets the edge.
-- The time of a record written offline needs no change here: the create functions already store the time they are given.
-- Built on 202608050007 (the only earlier definition). No stored pin is changed.

create or replace function public.move_drawing_pin(
  p_pin_id uuid,
  p_x_ratio numeric,
  p_y_ratio numeric
)
returns public.drawing_pins
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_pin public.drawing_pins;
  -- Rounded as the columns are, so a move that is sent twice finds the pin in place.
  v_x numeric := round(p_x_ratio, 7);
  v_y numeric := round(p_y_ratio, 7);
begin
  select pin.* into v_pin
  from public.drawing_pins pin
  where pin.id = p_pin_id
  for update;

  if not found then
    raise exception 'Drawing pin not found' using errcode = 'P0002';
  end if;
  if not app_private.has_project_permission(v_pin.project_id, 'files.manage') then
    raise exception 'Missing files.manage permission' using errcode = '42501';
  end if;
  if v_pin.status <> 'active' then
    raise exception 'Only an active drawing pin can be moved' using errcode = '23514';
  end if;
  if p_x_ratio is null or p_y_ratio is null or p_x_ratio not between 0 and 1 or p_y_ratio not between 0 and 1 then
    raise exception 'Invalid drawing pin coordinates' using errcode = '22023';
  end if;

  if v_pin.area_points is not null then
    select
      least(greatest(v_x, v_pin.x_ratio - min((point ->> 0)::numeric)), v_pin.x_ratio + 1 - max((point ->> 0)::numeric)),
      least(greatest(v_y, v_pin.y_ratio - min((point ->> 1)::numeric)), v_pin.y_ratio + 1 - max((point ->> 1)::numeric))
    into v_x, v_y
    from jsonb_array_elements(v_pin.area_points) point;
    -- Rounded toward the old place, so rounding never pushes a corner off the page.
    v_x := v_pin.x_ratio + trunc(v_x - v_pin.x_ratio, 7);
    v_y := v_pin.y_ratio + trunc(v_y - v_pin.y_ratio, 7);
  end if;

  if v_pin.x_ratio = v_x and v_pin.y_ratio = v_y then
    return v_pin;
  end if;

  update public.drawing_pins
  set x_ratio = v_x,
    y_ratio = v_y,
    area_points = (
      select jsonb_agg(jsonb_build_array(
        (corner.point ->> 0)::numeric + v_x - v_pin.x_ratio,
        (corner.point ->> 1)::numeric + v_y - v_pin.y_ratio
      ) order by corner.position)
      from jsonb_array_elements(v_pin.area_points) with ordinality corner(point, position)
    )
  where id = v_pin.id
  returning * into v_pin;
  return v_pin;
end;
$$;

revoke all on function public.move_drawing_pin(uuid,numeric,numeric) from public, anon;
grant execute on function public.move_drawing_pin(uuid,numeric,numeric) to authenticated;

notify pgrst, 'reload schema';
