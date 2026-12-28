begin;

create schema if not exists fiesta_privada;
revoke all on schema fiesta_privada from public, anon, authenticated;

create table if not exists fiesta_privada.colores (
  id integer generated always as identity primary key,
  color text not null unique,
  hex text not null check (hex ~ '^#[0-9A-Fa-f]{6}$'),
  cupo integer not null check (cupo > 0)
);

-- Conserva el color de las confirmaciones previas al actualizar el nombre.
update fiesta_privada.colores
set color = 'Rosado'
where color = 'Rosa'
  and not exists (select 1 from fiesta_privada.colores where color = 'Rosado');

insert into fiesta_privada.colores (color, hex, cupo) values
  ('Azul', '#4287FF', 1), ('Amarillo', '#FFD748', 1), ('Rojo', '#F55366', 1),
  ('Verde', '#62CF85', 1), ('Blanco', '#FFF7E8', 2), ('Anaranjado', '#FB9C49', 1),
  ('Marrón', '#986342', 2), ('Rosado', '#F783AE', 1), ('Negro', '#28212B', 1)
on conflict (color) do update set hex = excluded.hex, cupo = excluded.cupo;



create table if not exists fiesta_privada.respuestas (
  token uuid primary key,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 80),
  asiste boolean not null,
  color_id integer references fiesta_privada.colores(id),
  check (asiste = (color_id is not null))
);

alter table fiesta_privada.colores enable row level security;
alter table fiesta_privada.respuestas enable row level security;

create or replace function public.fiesta_estado(p_token uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'cerrada', now() >= timestamptz '2026-12-31 00:00:00-03',
    'colores', (select jsonb_agg(jsonb_build_object('color', c.color, 'hex', c.hex) order by c.id)
                from fiesta_privada.colores c where c.color in ('Azul', 'Amarillo', 'Rojo', 'Verde', 'Blanco', 'Anaranjado', 'Marrón', 'Rosado', 'Negro')),
    'respuesta', (
      select jsonb_build_object('nombre', r.nombre, 'asiste', r.asiste, 'color', c.color, 'hex', c.hex)
      from fiesta_privada.respuestas r
      left join fiesta_privada.colores c on c.id = r.color_id
      where r.token = p_token
    )
  );
$$;

create or replace function public.fiesta_confirmar(p_token uuid, p_nombre text, p_asiste boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  elegido integer;
  nuevo_sorteo boolean := false;
begin
  if p_token is null or p_asiste is null or p_nombre is null
     or char_length(btrim(p_nombre)) not between 1 and 80 then
    raise exception 'Respuesta inválida' using errcode = '22023';
  end if;

  -- Todas las confirmaciones comparten el mismo bloqueo hasta terminar la transacción.
  perform pg_advisory_xact_lock(2027, 1231);
  if clock_timestamp() >= timestamptz '2026-12-31 00:00:00-03' then
    return jsonb_build_object('error', 'cerrada');
  end if;

  if p_asiste then
    select r.color_id into elegido from fiesta_privada.respuestas r where r.token = p_token;
    if elegido is null then
      select c.id into elegido
      from fiesta_privada.colores c
      cross join lateral (
        select count(*) as asignados
        from fiesta_privada.respuestas r
        where r.color_id = c.id
      ) as uso
      where c.color in ('Azul', 'Amarillo', 'Rojo', 'Verde', 'Blanco', 'Anaranjado', 'Marrón', 'Rosado', 'Negro')
        and uso.asignados < 2
      order by (uso.asignados >= c.cupo), random()
      limit 1;

      if elegido is null then
        return jsonb_build_object('error', 'sin_colores');
      end if;
      nuevo_sorteo := true;
    end if;
  end if;

  insert into fiesta_privada.respuestas (token, nombre, asiste, color_id)
  values (p_token, btrim(p_nombre), p_asiste, elegido)
  on conflict (token) do update
  set nombre = excluded.nombre, asiste = excluded.asiste, color_id = excluded.color_id;

  return (public.fiesta_estado(p_token) -> 'respuesta') || jsonb_build_object('sorteado', nuevo_sorteo);
end;
$$;

revoke all on function public.fiesta_estado(uuid) from public, anon, authenticated;
revoke all on function public.fiesta_confirmar(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.fiesta_estado(uuid) to anon;
grant execute on function public.fiesta_confirmar(uuid, text, boolean) to anon;

commit;
