-- The pharmacy owner's mobile number, asked when a pharmacy is made, so the app owner can reach new
-- pharmacies (2026-11-29). (Marked { added: 21 } in src/schema.js.) Hidden from the data API: only the
-- owner (through owner_phone / set_owner_phone) and the app admin (admin_pharmacies) read it.
-- Additive: existing pharmacies keep working with no number until the owner adds one.
--
-- Rollback (only if needed; nothing else depends on it):
--   ALTER TABLE pharmacies DROP COLUMN owner_phone;
ALTER TABLE pharmacies ADD COLUMN owner_phone TEXT;
