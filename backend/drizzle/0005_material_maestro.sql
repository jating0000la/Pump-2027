CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"attempts" integer DEFAULT 1 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_collection_nozzles" (
	"collection_id" uuid NOT NULL,
	"nozzle_id" uuid NOT NULL,
	"nozzle" text NOT NULL,
	"tank" text NOT NULL,
	"fuel" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_collections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shift_date" date NOT NULL,
	"machine" text NOT NULL,
	"method" text NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"salesperson" text DEFAULT '' NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"request_hash" text NOT NULL,
	"recorded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_collections_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "payment_collections_amount_valid" CHECK ("payment_collections"."amount" > 0 and "payment_collections"."amount" <= 999999999.99),
	CONSTRAINT "payment_collections_method_valid" CHECK ("payment_collections"."method" in ('Cash','UPI','Fleet','Bank Transfer','Other'))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tanks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"fuel" text NOT NULL,
	"diameter_cm" numeric(8, 2) NOT NULL,
	"length_cm" numeric(8, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "tanks_dimensions_valid" CHECK ("tanks"."diameter_cm" > 0 and "tanks"."diameter_cm" <= 10000 and "tanks"."length_cm" > 0 and "tanks"."length_cm" <= 10000)
);
--> statement-breakpoint
CREATE TABLE "tank_nozzles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tank_id" uuid NOT NULL,
	"name" text NOT NULL,
	"machine" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"username" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text DEFAULT 'collector' NOT NULL,
	"permissions" text[] DEFAULT '{}'::text[] NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"must_change_password" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_role_valid" CHECK ("users"."role" in ('admin', 'collector')),
	CONSTRAINT "users_username_valid" CHECK ("users"."username" ~ '^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,39}$'),
	CONSTRAINT "users_permissions_valid" CHECK ("users"."permissions" <@ ARRAY['tank-master','daily-entry','fuel-rate','stock-report','payment-collection','payment-collection-report']::text[])
);
--> statement-breakpoint
DROP INDEX "fuel_rates_fuel_name_shift_date_idx";--> statement-breakpoint
DROP INDEX "nozzle_entries_nozzle_shift_date_idx";--> statement-breakpoint
DROP INDEX "opening_stocks_tank_shift_date_idx";--> statement-breakpoint
ALTER TABLE "dip_tests" ADD COLUMN "tank_id" uuid;--> statement-breakpoint
ALTER TABLE "dip_tests" ADD COLUMN "recorded_by" uuid;--> statement-breakpoint
ALTER TABLE "dip_tests" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fuel_in_entries" ADD COLUMN "machine" text;--> statement-breakpoint
ALTER TABLE "fuel_in_entries" ADD COLUMN "tank_id" uuid;--> statement-breakpoint
ALTER TABLE "fuel_in_entries" ADD COLUMN "nozzle_id" uuid;--> statement-breakpoint
ALTER TABLE "fuel_in_entries" ADD COLUMN "recorded_by" uuid;--> statement-breakpoint
ALTER TABLE "fuel_in_entries" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fuel_rates" ADD COLUMN "recorded_by" uuid;--> statement-breakpoint
ALTER TABLE "fuel_rates" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "nozzle_entries" ADD COLUMN "machine" text;--> statement-breakpoint
ALTER TABLE "nozzle_entries" ADD COLUMN "tank_id" uuid;--> statement-breakpoint
ALTER TABLE "nozzle_entries" ADD COLUMN "nozzle_id" uuid;--> statement-breakpoint
ALTER TABLE "nozzle_entries" ADD COLUMN "recorded_by" uuid;--> statement-breakpoint
ALTER TABLE "nozzle_entries" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "opening_stocks" ADD COLUMN "tank_id" uuid;--> statement-breakpoint
ALTER TABLE "opening_stocks" ADD COLUMN "recorded_by" uuid;--> statement-breakpoint
ALTER TABLE "opening_stocks" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_collection_nozzles" ADD CONSTRAINT "payment_collection_nozzles_collection_id_payment_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."payment_collections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_collection_nozzles" ADD CONSTRAINT "payment_collection_nozzles_nozzle_id_tank_nozzles_id_fk" FOREIGN KEY ("nozzle_id") REFERENCES "public"."tank_nozzles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_collections" ADD CONSTRAINT "payment_collections_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tank_nozzles" ADD CONSTRAINT "tank_nozzles_tank_id_tanks_id_fk" FOREIGN KEY ("tank_id") REFERENCES "public"."tanks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_events_created_idx" ON "audit_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_events_actor_idx" ON "audit_events" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "auth_rate_limits_expiry_idx" ON "auth_rate_limits" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_collection_nozzles_unique" ON "payment_collection_nozzles" USING btree ("collection_id","nozzle_id");--> statement-breakpoint
CREATE INDEX "payment_collections_shift_machine_idx" ON "payment_collections" USING btree ("shift_date","machine");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expiry_idx" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "tanks_name_unique" ON "tanks" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "tank_nozzles_name_unique" ON "tank_nozzles" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "tank_nozzles_tank_idx" ON "tank_nozzles" USING btree ("tank_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_username_unique" ON "users" USING btree (lower("username"));--> statement-breakpoint
ALTER TABLE "dip_tests" ADD CONSTRAINT "dip_tests_tank_id_tanks_id_fk" FOREIGN KEY ("tank_id") REFERENCES "public"."tanks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dip_tests" ADD CONSTRAINT "dip_tests_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_in_entries" ADD CONSTRAINT "fuel_in_entries_tank_id_tanks_id_fk" FOREIGN KEY ("tank_id") REFERENCES "public"."tanks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_in_entries" ADD CONSTRAINT "fuel_in_entries_nozzle_id_tank_nozzles_id_fk" FOREIGN KEY ("nozzle_id") REFERENCES "public"."tank_nozzles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_in_entries" ADD CONSTRAINT "fuel_in_entries_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_rates" ADD CONSTRAINT "fuel_rates_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nozzle_entries" ADD CONSTRAINT "nozzle_entries_tank_id_tanks_id_fk" FOREIGN KEY ("tank_id") REFERENCES "public"."tanks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nozzle_entries" ADD CONSTRAINT "nozzle_entries_nozzle_id_tank_nozzles_id_fk" FOREIGN KEY ("nozzle_id") REFERENCES "public"."tank_nozzles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nozzle_entries" ADD CONSTRAINT "nozzle_entries_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opening_stocks" ADD CONSTRAINT "opening_stocks_tank_id_tanks_id_fk" FOREIGN KEY ("tank_id") REFERENCES "public"."tanks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opening_stocks" ADD CONSTRAINT "opening_stocks_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fuel_rates_fuel_name_shift_date_idx" ON "fuel_rates" USING btree (lower("fuel_name"),"shift_date");--> statement-breakpoint
CREATE UNIQUE INDEX "nozzle_entries_nozzle_shift_date_idx" ON "nozzle_entries" USING btree (lower("nozzle"),"shift_date");--> statement-breakpoint
CREATE UNIQUE INDEX "opening_stocks_tank_shift_date_idx" ON "opening_stocks" USING btree (lower("tank"),"shift_date");--> statement-breakpoint
ALTER TABLE "dip_tests" ADD CONSTRAINT "dip_tests_geometry_valid" CHECK ("dip_tests"."diameter_cm" > 0 and "dip_tests"."length_cm" > 0 and "dip_tests"."dip_cm" >= 0 and "dip_tests"."dip_cm" <= "dip_tests"."diameter_cm" and "dip_tests"."dip_liters" >= 0 and "dip_tests"."dip_liters" <= "dip_tests"."capacity_liters");--> statement-breakpoint
ALTER TABLE "fuel_in_entries" ADD CONSTRAINT "fuel_in_entries_qty_valid" CHECK ("fuel_in_entries"."qty" > 0 and "fuel_in_entries"."qty" <= 100000);--> statement-breakpoint
ALTER TABLE "fuel_in_entries" ADD CONSTRAINT "fuel_in_entries_details_valid" CHECK (("fuel_in_entries"."purpose" = 'Purchase' and length(trim("fuel_in_entries"."invoice_no")) > 0) or ("fuel_in_entries"."purpose" = 'Testing' and length(trim("fuel_in_entries"."nozzle")) > 0));--> statement-breakpoint
ALTER TABLE "fuel_rates" ADD CONSTRAINT "fuel_rates_rate_valid" CHECK ("fuel_rates"."rate_per_liter" > 0 and "fuel_rates"."rate_per_liter" <= 100000);--> statement-breakpoint
ALTER TABLE "nozzle_entries" ADD CONSTRAINT "nozzle_entries_readings_valid" CHECK ("nozzle_entries"."current_reading" >= "nozzle_entries"."previous_reading" and "nozzle_entries"."previous_reading" >= 0 and "nozzle_entries"."sale_qty" = "nozzle_entries"."current_reading" - "nozzle_entries"."previous_reading");--> statement-breakpoint
ALTER TABLE "opening_stocks" ADD CONSTRAINT "opening_stocks_qty_valid" CHECK ("opening_stocks"."qty" >= 0 and "opening_stocks"."qty" <= 1000000000000);