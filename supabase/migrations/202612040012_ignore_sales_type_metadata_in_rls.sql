begin;

-- Sales_Monthly carries Sales Type as descriptive metadata, not ownership.
-- Ignore it in both scope guards so valid targets remain visible to their owner.
create or replace function public.fade_manager_can_read_active_sales_data(candidate_sales_id text, source_data jsonb)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.fade_current_role() is distinct from 'sales_manager' then
    return false;
  end if;

  if candidate_sales_id is null
    or candidate_sales_id not in ('SLS-ARU', 'SLS-ALD', 'SLS-AKI', 'SLS-NIK', 'SLS-NUR', 'SLS-ROL')
    or not public.fade_is_aru_active_sales_id(candidate_sales_id) then
    return false;
  end if;

  if source_data is null or jsonb_typeof(source_data) <> 'object' then
    return true;
  end if;

  return not exists (
    select 1
    from jsonb_each_text(source_data) as field(key, value)
    where lower(field.key) ~ '(sales|pic)'
      and lower(field.key) not in ('salesmappingstatus', 'salestype')
      and case
        when lower(field.key) ~ '(salesid|sales_id|picid|pic_id)$' then
          btrim(field.value) <> ''
          and lower(btrim(field.value)) <> 'no sales'
          and btrim(field.value) not in ('SLS-ARU', 'SLS-ALD', 'SLS-AKI', 'SLS-NIK', 'SLS-NUR', 'SLS-ROL')
        else
          btrim(field.value) <> ''
          and lower(btrim(field.value)) <> 'no sales'
          and not public.fade_is_aru_active_sales_name(field.value)
      end
  );
end;
$$;

create or replace function public.fade_sales_can_read_own_sales_data(source_data jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.fade_current_role() = 'sales'
    and not exists (
      select 1
      from jsonb_each_text(case when jsonb_typeof(source_data) = 'object' then source_data else '{}'::jsonb end) as field(key, value)
      where lower(field.key) ~ '(sales|pic)'
        and lower(field.key) not in ('salesmappingstatus', 'salestype')
        and case
          when lower(field.key) ~ '(salesid|sales_id|picid|pic_id)$' then
            btrim(field.value) <> ''
            and lower(btrim(field.value)) <> 'no sales'
            and btrim(field.value) <> public.fade_current_sales_id()
          else
            btrim(field.value) <> ''
            and lower(btrim(field.value)) <> 'no sales'
            and not public.fade_sales_attribution_is_current(field.value)
        end
    )
$$;

revoke all on function public.fade_manager_can_read_active_sales_data(text, jsonb) from public, anon;
revoke all on function public.fade_sales_can_read_own_sales_data(jsonb) from public, anon;
grant execute on function public.fade_manager_can_read_active_sales_data(text, jsonb) to authenticated;
grant execute on function public.fade_sales_can_read_own_sales_data(jsonb) to authenticated;

commit;
