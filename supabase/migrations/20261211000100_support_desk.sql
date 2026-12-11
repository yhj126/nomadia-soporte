create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (btrim(display_name) <> ''),
  role text not null check (role in ('admin', 'owner')),
  unique (id, role)
);

create table public.categories (
  id text primary key check (id in ('reservas', 'facturacion', 'destino', 'tecnico')),
  name text not null check (btrim(name) <> ''),
  owner_id uuid not null unique,
  owner_role text generated always as ('owner'::text) stored,
  foreign key (owner_id, owner_role) references public.profiles (id, role),
  unique (id, owner_id)
);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('email', 'manual')),
  source_id text unique,
  received_at timestamptz not null default now(),
  from_name text not null default '',
  from_email text not null check (btrim(from_email) <> ''),
  subject text not null check (btrim(subject) <> ''),
  body text not null check (btrim(body) <> ''),
  status text not null default 'nuevo'
    check (status in ('nuevo', 'en_curso', 'esperando_cliente', 'resuelto')),
  category_id text,
  owner_id uuid,
  model_category_id text references public.categories (id),
  confidence double precision,
  reason text,
  check (
    (source = 'email' and source_id is not null and btrim(source_id) <> '')
    or (source = 'manual' and source_id is null)
  ),
  check (
    (model_category_id is null and category_id is null and confidence is null and reason is null)
    or (model_category_id is not null and category_id is not null and confidence is not null
        and confidence between 0 and 1 and reason is not null and btrim(reason) <> '')
  ),
  foreign key (category_id, owner_id) references public.categories (id, owner_id)
    match full on update cascade
);

create index tickets_owner_received_idx on public.tickets (owner_id, received_at desc);
create index tickets_received_idx on public.tickets (received_at desc);

create table public.ticket_events (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  event_type text not null check (event_type in ('status_changed', 'category_changed')),
  old_value text,
  new_value text not null,
  actor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index ticket_events_ticket_idx on public.ticket_events (ticket_id, id);

create schema nomadia_private;
revoke all on schema nomadia_private from public, anon, authenticated;
grant usage on schema nomadia_private to authenticated;

create function nomadia_private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

create function nomadia_private.assign_ticket_owner()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if old.model_category_id is not null and
       (new.model_category_id, new.confidence, new.reason)
         is distinct from (old.model_category_id, old.confidence, old.reason) then
      raise exception 'La propuesta inicial del modelo es inmutable.';
    end if;
    if old.model_category_id is null and new.category_id is distinct from new.model_category_id then
      raise exception 'La asignación inicial debe coincidir con la propuesta del modelo.';
    end if;
  elsif new.category_id is distinct from new.model_category_id then
    raise exception 'La asignación inicial debe coincidir con la propuesta del modelo.';
  end if;

  if new.category_id is null then
    new.owner_id := null;
  else
    select c.owner_id into strict new.owner_id
    from public.categories c where c.id = new.category_id;
  end if;
  return new;
end;
$$;

create trigger assign_ticket_owner
before insert or update of category_id, owner_id, model_category_id, confidence, reason on public.tickets
for each row execute function nomadia_private.assign_ticket_owner();

create function nomadia_private.log_ticket_changes()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    insert into public.ticket_events (ticket_id, event_type, old_value, new_value, actor_id)
    values (new.id, 'status_changed', old.status, new.status, auth.uid());
  end if;
  if new.category_id is distinct from old.category_id then
    insert into public.ticket_events (ticket_id, event_type, old_value, new_value, actor_id)
    values (new.id, 'category_changed', old.category_id, new.category_id, auth.uid());
  end if;
  return new;
end;
$$;

create trigger log_ticket_changes after update of category_id, status on public.tickets
for each row execute function nomadia_private.log_ticket_changes();

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_events enable row level security;

create policy read_profiles on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select nomadia_private.is_admin()));

create policy read_categories on public.categories for select to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid())));

create policy read_tickets on public.tickets for select to authenticated
using (owner_id = (select auth.uid()) or (select nomadia_private.is_admin()));

create policy read_ticket_events on public.ticket_events for select to authenticated
using (exists (select 1 from public.tickets t where t.id = ticket_id));

-- Los permisos de escritura del navegador se limitan a estas dos operaciones.
create function public.set_ticket_status(p_ticket_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_status is null or p_status not in ('nuevo','en_curso','esperando_cliente','resuelto') then
    raise exception 'Estado desconocido.' using errcode = '22023';
  end if;
  update public.tickets
  set status = p_status
  where id = p_ticket_id
    and (owner_id = (select auth.uid()) or (select nomadia_private.is_admin()));
  if not found then
    raise exception 'Ticket no disponible.' using errcode = '42501';
  end if;
end;
$$;

create function public.correct_ticket_category(p_ticket_id uuid, p_category_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not nomadia_private.is_admin() then
    raise exception 'Se requiere acceso de administración.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.categories where id = p_category_id) then
    raise exception 'Categoría desconocida.' using errcode = '22023';
  end if;
  update public.tickets
  set category_id = p_category_id
  where id = p_ticket_id and model_category_id is not null;
  if not found then
    raise exception 'El ticket debe tener una clasificación previa.' using errcode = '22023';
  end if;
end;
$$;

revoke all on public.profiles, public.categories, public.tickets, public.ticket_events
from public, anon, authenticated;
grant select on public.profiles, public.categories, public.tickets, public.ticket_events
to authenticated;
grant select, insert, update, delete on public.profiles, public.categories, public.tickets, public.ticket_events
to service_role;
grant usage, select on sequence public.ticket_events_id_seq to service_role;

revoke all on all functions in schema nomadia_private from public, anon, authenticated;
grant execute on function nomadia_private.is_admin() to authenticated;
revoke all on function public.set_ticket_status(uuid, text),
  public.correct_ticket_category(uuid, text) from public, anon, authenticated;
grant execute on function public.set_ticket_status(uuid, text),
  public.correct_ticket_category(uuid, text) to authenticated;
