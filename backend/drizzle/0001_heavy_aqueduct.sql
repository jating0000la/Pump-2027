CREATE TABLE "fuel_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shift_date" date NOT NULL,
	"fuel_name" text NOT NULL,
	"rate_per_liter" numeric(10, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "fuel_rates_fuel_name_shift_date_idx" ON "fuel_rates" USING btree ("fuel_name","shift_date");--> statement-breakpoint
CREATE INDEX "fuel_rates_shift_date_idx" ON "fuel_rates" USING btree ("shift_date");