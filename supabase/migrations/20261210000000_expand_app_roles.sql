-- Expand the application role enum with the roles already offered by the UI.
--
-- Kept in its own migration because PostgreSQL requires a new enum value to be
-- committed before it can be referenced as a typed literal. Later migrations
-- compare roles as text so the consolidated script also runs safely.

alter type public.app_role add value if not exists 'property_manager';
alter type public.app_role add value if not exists 'viewer';
