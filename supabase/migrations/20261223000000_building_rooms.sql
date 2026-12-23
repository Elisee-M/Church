-- Total rooms per building.
--
-- Buildings already group floors and rentable spaces. This adds the physical
-- room capacity the property dashboard uses to show how many places are taken
-- versus free.

alter table public.buildings
  add column if not exists number_of_rooms integer not null default 0
  check (number_of_rooms >= 0);

create index if not exists buildings_number_of_rooms_idx
  on public.buildings(organization_id, number_of_rooms);
