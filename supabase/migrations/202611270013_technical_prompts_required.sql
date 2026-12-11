-- V5 · Excel v5.0 `Technical Prompts`: the activity-specific technical fields of Works Ongoing field 16 and Works Completed
-- field 8.1. The fields the sheet marks "Required? Yes" for the chosen Work discipline + Activity must be answered when a
-- Works record is saved from the v5 form (its spec carries `_rules`), as the other required fields are
-- (app_private.spec_violations). Calculated rows (Result, settlement) and file rows are not typed. An older record keeps
-- what it has while its activity and answers are not changed. The list is generated from the sheet
-- (apps/web/lib/forms/spec-forms.ts technicalRequiredMap; tests/technical-prompts.test.mjs keeps them equal).

create or replace function app_private.technical_required()
returns jsonb
language sql
immutable
set search_path = pg_catalog
as $rules$
  select '{"Earthworks & Ground Improvement":{"Bulk Excavation":["Excavation depth","Soil type encountered","Groundwater encountered","Side support / shoring used"],"Trench Excavation":["Excavation depth","Soil type encountered","Groundwater encountered","Side support / shoring used"],"Foundation Excavation":["Excavation depth","Soil type encountered","Groundwater encountered","Side support / shoring used"],"Dewatering":["Dewatering method"],"Filling & Backfilling":["Fill material","Layer thickness (compacted)"],"Subgrade Preparation":["Fill material","Layer thickness (compacted)"],"Compaction & Testing":["Test type","Required compaction","Achieved compaction"],"Sand Filling / Site Raising (Ophoging)":["Sand source / borrow pit","Layer thickness","Level reached"],"Preloading & Settlement Monitoring":["Settlement plate / marker ID","Measured level"]},"Foundations & Substructure":{"Piling":["Pile type","Pile ID","Pile section / diameter","Installed length"],"Pile Testing":["Test type","Pile ID","Result"],"Anti-Termite Soil Treatment":["Product / active ingredient","Application rate"]},"Concrete & Reinforced Concrete":{"Formwork & Falsework":["Formwork type","Props / falsework checked"],"Reinforcement Fixing":["Bar diameters used","Concrete cover"],"Concrete Pouring":["Supplier / batching","Placement method","Pre-pour release"],"Blinding / Lean Concrete":["Concrete grade / mix","Supplier / batching","Placement method","Cube sample ref.","Pre-pour release"],"Concrete Curing & Protection":["Curing method"],"Concrete Testing":["Test type","Sample ID / element"],"Precast Concrete Installation":["Element ID","Bearing / level checked","Connections grouted / fixed"]},"Structural Steel & Metal Works":{"Steel Erection":["Member / connection ID","Alignment / plumb checked"],"Bolting & Connections":["Member / connection ID","Alignment / plumb checked"],"Welding":["Welder ID / qualification","NDT method"],"Protective Coating / Fireproofing":["Coating system / product","Coat number"]},"Masonry & Wall Construction":{"Concrete Blockwork":["Unit type / size","Mortar mix"],"Brickwork":["Unit type / size","Mortar mix"],"Reinforced Masonry":["Unit type / size","Mortar mix"],"AAC / Lightweight Blockwork":["Unit type / size","Mortar mix"]},"Architectural & Interior Finishes":{"Plastering / Rendering":["Number of coats"],"Screeding":["Screed thickness"],"Floor Tiling":["Tile type / size"],"Wall Tiling":["Tile type / size"],"Painting & Decorating":["Product / colour code","Coat"]},"Waterproofing & Roofing":{"Roof Sheets & Coverings":["Sheet type","Thickness / gauge"],"Roof Structure":["Structure material","Uplift straps / anchors installed"],"Waterproofing Testing":["Test type","Test duration","Result"]},"Plumbing, Sanitary & Drainage Services":{"Pipe Pressure / Leakage Testing":["System / section","Test pressure","Test duration","Pressure drop","Result"],"Domestic Water Supply":["Pipe material","Diameter"],"Sanitary Plumbing":["Pipe material","Diameter"],"Stormwater Pipework":["Pipe material","Diameter"],"Septic Tank & Soakaway (Zinkput)":["Tank type","Capacity"],"Elevated Water Tank & Stand":["Tank capacity","Stand type"]},"Electrical & ELV Services":{"Cable Pulling & Termination":["Cable type / size","Circuit / DB reference"],"Electrical Testing & Certification":["DB / circuit reference","Insulation resistance","Result"],"Solar PV Installation":["Installed capacity"]},"External Civil Works & Infrastructure":{"Road Base & Asphalt":["Layer","Compacted thickness"],"Road Formation & Subbase":["Layer","Compacted thickness"],"Stormwater Channels & Culverts":["Pipe / culvert size"],"Paving & Interlocking Blocks":["Block type / thickness"]},"Timber Structures & Carpentry":{"Timber Frame & Wall Construction":["Timber species","Section size","Preservative treatment"],"Timber Floor Construction":["Timber species","Section size","Preservative treatment"],"Timber Roof Trusses & Rafters":["Timber species","Section size","Preservative treatment"],"Timber Cladding & Boarding":["Timber species","Section size","Preservative treatment"],"Timber Treatment & Preservation":["Product","Method"]},"Mechanical & HVAC Services":{"Lifts / Elevators":["Lift ID"]}}'::jsonb;
$rules$;

create or replace function app_private.validate_technical_prompts()
returns trigger
language plpgsql
set search_path = pg_catalog, public, app_private
as $$
declare
  v_spec jsonb := new.details -> 'spec';
  v_old jsonb := case when tg_op = 'UPDATE' then old.details -> 'spec' end;
  v_required jsonb;
  v_label text;
  v_missing text[] := array[]::text[];
begin
  if (select auth.uid()) is null or new.register_type not in ('works_ongoing', 'works_completed')
    or jsonb_typeof(v_spec) is distinct from 'object' or not (v_spec ? '_rules') then
    return new;
  end if;
  if tg_op = 'UPDATE'
    and (v_spec -> 'discipline') is not distinct from (v_old -> 'discipline')
    and (v_spec -> 'activity') is not distinct from (v_old -> 'activity')
    and (v_spec -> 'activity_answers') is not distinct from (v_old -> 'activity_answers') then
    return new;
  end if;
  v_required := app_private.technical_required() -> (v_spec ->> 'discipline') -> (v_spec ->> 'activity');
  if v_required is null then
    return new;
  end if;
  for v_label in select jsonb_array_elements_text(v_required) loop
    if not exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(v_spec -> 'activity_answers') = 'array' then v_spec -> 'activity_answers' else '[]'::jsonb end) answer
      where answer ->> 'step' = v_label and nullif(btrim(coalesce(answer ->> 'answer', '')), '') is not null
    ) then
      v_missing := array_append(v_missing, 'Required: ' || v_label);
    end if;
  end loop;
  if cardinality(v_missing) > 0 then
    raise exception 'The form cannot be saved: %', array_to_string(v_missing, '; ') using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists project_register_entries_zz3_technical_prompts on public.project_register_entries;
create trigger project_register_entries_zz3_technical_prompts before insert or update of details on public.project_register_entries
  for each row execute function app_private.validate_technical_prompts();
