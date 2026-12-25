-- The shop logo printed on the bill (a small image as a data URL).
ALTER TABLE "Setting" ADD COLUMN "logo" TEXT NOT NULL DEFAULT '';
