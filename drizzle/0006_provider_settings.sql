CREATE TABLE "provider_settings" (
	"provider_name" text PRIMARY KEY NOT NULL,
	"enabled" boolean NOT NULL,
	"sync_interval_minutes" integer NOT NULL,
	"options" jsonb NOT NULL,
	"sealed_secret" text,
	"updated_at" timestamp with time zone NOT NULL
);
