ALTER TABLE "orders" ADD COLUMN "price_per_kg" numeric(18, 2);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "agreed_deadline" date;--> statement-breakpoint
-- Orders made before these columns take what their trip says now.
UPDATE "orders" SET "price_per_kg" = "trips"."price_per_kg", "agreed_deadline" = "trips"."deadline" FROM "trips" WHERE "trips"."id" = "orders"."trip_id";--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "agreed_deadline" SET NOT NULL;
