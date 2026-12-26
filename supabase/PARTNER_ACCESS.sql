-- MICOWEB SOLUTIONS: provision the confirmed first partner account.
-- This UUID is the Auth user ID provided in the project setup conversation.
insert into public.partner_members (user_id, display_name, active)
values ('21db5b92-66c1-423f-973c-a7609b1cd2d6', 'MICOWEB Partner 01', true)
on conflict (user_id) do update
set display_name = excluded.display_name,
    active = true;

-- Add partner 02 only after creating their separate Auth account.
-- Replace the placeholder with the second partner's Auth user UUID, then run:
-- insert into public.partner_members (user_id, display_name, active)
-- values ('SECOND_PARTNER_AUTH_UUID', 'MICOWEB Partner 02', true)
-- on conflict (user_id) do update set display_name = excluded.display_name, active = true;
