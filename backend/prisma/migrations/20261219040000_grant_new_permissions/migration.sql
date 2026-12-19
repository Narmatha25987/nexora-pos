-- A role whose permission list was saved by an admin does not pick up new default permissions by itself.
-- Add the new till and cash-closing permissions to saved Cashier and Manager lists (safe to run twice).
UPDATE "RolePermission"
SET "permissions" = (
  SELECT COALESCE(jsonb_agg(DISTINCT e), '[]'::jsonb)
  FROM jsonb_array_elements("permissions" || '["shift.operate","availability.toggle","cash_register.view"]'::jsonb) AS e
)
WHERE "role" = 'CASHIER';

UPDATE "RolePermission"
SET "permissions" = (
  SELECT COALESCE(jsonb_agg(DISTINCT e), '[]'::jsonb)
  FROM jsonb_array_elements("permissions" || '["shift.operate","availability.toggle","cash_register.view","drawer.payout","day.close","discounts.view","discounts.edit"]'::jsonb) AS e
)
WHERE "role" = 'MANAGER';
