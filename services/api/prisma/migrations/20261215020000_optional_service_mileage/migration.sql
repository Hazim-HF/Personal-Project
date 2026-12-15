-- A visit can be saved without an odometer reading.
ALTER TABLE "service_records" ALTER COLUMN "mileage" DROP NOT NULL;
