-- Email on public registration requests.
--
-- New registrations collect a name, phone number and email so the superadmin
-- can create the person's login account when confirming the request. Existing
-- rows keep a null email.

alter table public.registration_requests
  add column if not exists email text;

create index if not exists registration_requests_email_idx
  on public.registration_requests (lower(email));
