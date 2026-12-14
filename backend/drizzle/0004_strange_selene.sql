CREATE TABLE "opening_stocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"shift_date" date NOT NULL,
	"tank" text NOT NULL,
	"fuel" text NOT NULL,
	"qty" numeric(16, 3) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "opening_stocks_tank_shift_date_idx" ON "opening_stocks" USING btree ("tank","shift_date");--> statement-breakpoint
CREATE INDEX "opening_stocks_shift_date_idx" ON "opening_stocks" USING btree ("shift_date");