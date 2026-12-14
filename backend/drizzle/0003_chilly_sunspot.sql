CREATE TABLE "dip_tests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"shift_date" date NOT NULL,
	"tank" text NOT NULL,
	"fuel" text NOT NULL,
	"diameter_cm" numeric(8, 2) NOT NULL,
	"length_cm" numeric(8, 2) NOT NULL,
	"dip_cm" numeric(8, 2) NOT NULL,
	"dip_liters" numeric(16, 3) NOT NULL,
	"capacity_liters" numeric(16, 3) NOT NULL
);
--> statement-breakpoint
CREATE INDEX "dip_tests_shift_date_idx" ON "dip_tests" USING btree ("shift_date");--> statement-breakpoint
CREATE INDEX "dip_tests_tank_idx" ON "dip_tests" USING btree ("tank");