-- Extra-ingredient prices were first entered as whole numbers in the old currency (10, 15, 20 ... 50).
-- Convert them to OMR (divide by 100, so 30 becomes 0.300). Any extra price below 5 is treated as already
-- being in OMR and is left alone, so prices you have already corrected on the Recipes screen are safe.
UPDATE "RecipeItem" SET "stepPrice" = ROUND("stepPrice" / 100, 3) WHERE "stepPrice" >= 5;
