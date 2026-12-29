CREATE TABLE "transaction_payloads" (
	"transaction_id" uuid PRIMARY KEY NOT NULL,
	"payload" jsonb NOT NULL,
	"synced_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sync_runs" ADD COLUMN "retry_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "transaction_payloads" ADD CONSTRAINT "transaction_payloads_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;