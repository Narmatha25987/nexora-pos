-- The shop bills only in OMR (3 decimals), with Oman VAT. Prices are not converted.
ALTER TABLE "Setting" ALTER COLUMN "currencyCode" SET DEFAULT 'OMR';
ALTER TABLE "Setting" ALTER COLUMN "decimals" SET DEFAULT 3;
ALTER TABLE "Setting" ALTER COLUMN "taxName" SET DEFAULT 'VAT';
UPDATE "Setting" SET "currencyCode" = 'OMR', "decimals" = 3, "taxName" = 'VAT', "taxPercent" = 5;
