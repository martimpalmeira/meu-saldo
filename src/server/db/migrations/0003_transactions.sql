-- Accent-insensitive search on descriptions ("cafe" finds "Café").
CREATE EXTENSION IF NOT EXISTS unaccent;--> statement-breakpoint
CREATE TYPE "public"."flow_direction" AS ENUM('in', 'out');--> statement-breakpoint
CREATE TYPE "public"."transaction_status" AS ENUM('paid', 'pending');--> statement-breakpoint
CREATE TYPE "public"."transaction_type" AS ENUM('expense', 'income', 'transfer');--> statement-breakpoint
CREATE TABLE "transaction" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "transaction_type" NOT NULL,
	"direction" "flow_direction" NOT NULL,
	"amount_cents" bigint NOT NULL,
	"date" date NOT NULL,
	"report_date" date NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"notes" text,
	"category_id" uuid,
	"account_id" uuid,
	"credit_card_id" uuid,
	"status" "transaction_status" DEFAULT 'paid' NOT NULL,
	"transfer_group_id" uuid,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transaction_user_id_id" UNIQUE("user_id","id"),
	CONSTRAINT "transaction_amount_positive" CHECK ("transaction"."amount_cents" > 0),
	CONSTRAINT "transaction_one_source" CHECK (num_nonnulls("transaction"."account_id", "transaction"."credit_card_id") = 1),
	CONSTRAINT "transaction_category_rule" CHECK (("transaction"."type" = 'transfer') = ("transaction"."category_id" IS NULL)),
	CONSTRAINT "transaction_direction_rule" CHECK (("transaction"."type" = 'expense' AND "transaction"."direction" = 'out') OR ("transaction"."type" = 'income' AND "transaction"."direction" = 'in') OR ("transaction"."type" = 'transfer' AND "transaction"."transfer_group_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_category_fk" FOREIGN KEY ("user_id","category_id") REFERENCES "public"."category"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_account_fk" FOREIGN KEY ("user_id","account_id") REFERENCES "public"."financial_account"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_credit_card_fk" FOREIGN KEY ("user_id","credit_card_id") REFERENCES "public"."credit_card"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transaction_user_date_idx" ON "transaction" USING btree ("user_id","date" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "transaction_user_report_date_idx" ON "transaction" USING btree ("user_id","report_date");--> statement-breakpoint
CREATE INDEX "transaction_user_category_idx" ON "transaction" USING btree ("user_id","category_id");--> statement-breakpoint
CREATE INDEX "transaction_user_account_idx" ON "transaction" USING btree ("user_id","account_id");--> statement-breakpoint
CREATE INDEX "transaction_user_transfer_idx" ON "transaction" USING btree ("user_id","transfer_group_id");