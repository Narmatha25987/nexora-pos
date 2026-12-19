-- The product is now called Nexora Point of Sale. Only a shop name that still has the old default is changed;
-- a name the owner typed in Settings is left alone.
UPDATE "Setting" SET "shopName" = 'Nexora Point of Sale' WHERE "shopName" = 'Nexora Touch POS';
