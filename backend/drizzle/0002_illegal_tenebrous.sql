CREATE TYPE "public"."fuel_in_purpose" AS ENUM('Purchase', 'Testing');--> statement-breakpoint
CREATE TABLE "fuel_in_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"shift_date" date NOT NULL,
	"tank" text NOT NULL,
	"fuel" text NOT NULL,
	"qty" numeric(12, 3) NOT NULL,
	"purpose" "fuel_in_purpose" NOT NULL,
	"invoice_no" text,
	"nozzle" text
);
--> statement-breakpoint
CREATE TABLE "nozzle_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"shift_date" date NOT NULL,
	"tank" text NOT NULL,
	"fuel" text NOT NULL,
	"nozzle" text NOT NULL,
	"current_reading" numeric(14, 3) NOT NULL,
	"previous_reading" numeric(14, 3) NOT NULL,
	"sale_qty" numeric(14, 3) NOT NULL
);
--> statement-breakpoint
CREATE INDEX "fuel_in_entries_shift_date_idx" ON "fuel_in_entries" USING btree ("shift_date");--> statement-breakpoint
CREATE INDEX "fuel_in_entries_purpose_idx" ON "fuel_in_entries" USING btree ("purpose");--> statement-breakpoint
CREATE UNIQUE INDEX "nozzle_entries_nozzle_shift_date_idx" ON "nozzle_entries" USING btree ("nozzle","shift_date");--> statement-breakpoint
CREATE INDEX "nozzle_entries_shift_date_idx" ON "nozzle_entries" USING btree ("shift_date");