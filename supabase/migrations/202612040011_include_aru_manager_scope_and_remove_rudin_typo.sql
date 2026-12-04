begin;

-- Aru's Manager view includes her own records and her five active team members.
create or replace function public.fade_is_aru_active_sales_id(candidate_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.fade_current_role() = 'sales_manager'
    and exists (
      select 1
      from public.fade_sales as s
      where s.id = candidate_id
        and s.is_active
        and ((s.id = 'SLS-ARU' and public.fade_canonical_sales_name(s.name) = 'aru')
          or (s.id = 'SLS-ALD' and public.fade_canonical_sales_name(s.name) = 'aldy')
          or (s.id = 'SLS-AKI' and public.fade_canonical_sales_name(s.name) = 'akim')
          or (s.id = 'SLS-NIK' and public.fade_canonical_sales_name(s.name) = 'niko')
          or (s.id = 'SLS-NUR' and public.fade_canonical_sales_name(s.name) = 'nurdin')
          or (s.id = 'SLS-ROL' and public.fade_canonical_sales_name(s.name) = 'ronald'))
    )
$$;

create or replace function public.fade_is_aru_active_sales_name(candidate_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.fade_current_role() = 'sales_manager'
    and public.fade_canonical_sales_name(candidate_name) in ('aru', 'aldy', 'akim', 'niko', 'nurdin', 'ronald')
    and (select count(*) = 1 and bool_and(s.is_active and public.fade_is_aru_active_sales_id(s.id))
      from public.fade_sales as s
      where public.fade_canonical_sales_name(s.name) = public.fade_canonical_sales_name(candidate_name))
$$;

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
      and lower(field.key) <> 'salesmappingstatus'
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

revoke all on function public.fade_is_aru_active_sales_id(text) from public, anon;
revoke all on function public.fade_is_aru_active_sales_name(text) from public, anon;
revoke all on function public.fade_manager_can_read_active_sales_data(text, jsonb) from public, anon;
grant execute on function public.fade_is_aru_active_sales_id(text) to authenticated;
grant execute on function public.fade_is_aru_active_sales_name(text) to authenticated;
grant execute on function public.fade_manager_can_read_active_sales_data(text, jsonb) to authenticated;

-- Do not remove an account while transaction rows still reference its stable ID.
do $$
begin
  if exists (select 1 from public.fade_invoices where sales_id = 'SLS-RUD')
    or exists (select 1 from public.fade_targets where sales_id = 'SLS-RUD')
    or exists (select 1 from public.fade_payment_ledger where sales_id = 'SLS-RUD')
    or exists (select 1 from public.fade_consignment_balances where sales_id = 'SLS-RUD') then
    raise exception 'SLS-RUD still owns transaction rows; reconcile them to Nurdin before removing the typo account';
  end if;
end;
$$;

-- The approved master identifies this typo as Nurdin; it contains no Rudin rows.
delete from auth.users as u
using public.fade_profiles as p
where p.user_id = u.id
  and p.app_role = 'sales'
  and p.sales_id = 'SLS-RUD';

delete from public.fade_profiles
where app_role = 'sales'
  and sales_id = 'SLS-RUD';

delete from public.fade_sales
where id = 'SLS-RUD';

commit;
