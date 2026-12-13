CREATE TYPE "public"."recurrence_frequency" AS ENUM('weekly', 'monthly', 'yearly');--> statement-breakpoint
CREATE TABLE "recurring_rule" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "transaction_type" NOT NULL,
	"amount_cents" bigint NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"notes" text,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"category_id" uuid NOT NULL,
	"account_id" uuid,
	"credit_card_id" uuid,
	"frequency" "recurrence_frequency" NOT NULL,
	"interval" smallint DEFAULT 1 NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"ended_on" date,
	"next_occurrence_date" date,
	"auto_mark_as_paid" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recurring_rule_user_id_id" UNIQUE("user_id","id"),
	CONSTRAINT "recurring_rule_type" CHECK ("recurring_rule"."type" IN ('expense', 'income')),
	CONSTRAINT "recurring_rule_amount_positive" CHECK ("recurring_rule"."amount_cents" > 0),
	CONSTRAINT "recurring_rule_one_source" CHECK (num_nonnulls("recurring_rule"."account_id", "recurring_rule"."credit_card_id") = 1),
	CONSTRAINT "recurring_rule_card_expense" CHECK ("recurring_rule"."credit_card_id" IS NULL OR "recurring_rule"."type" = 'expense'),
	CONSTRAINT "recurring_rule_interval" CHECK ("recurring_rule"."interval" BETWEEN 1 AND 52),
	CONSTRAINT "recurring_rule_end" CHECK ("recurring_rule"."end_date" IS NULL OR "recurring_rule"."end_date" >= "recurring_rule"."start_date")
);
--> statement-breakpoint
ALTER TABLE "transaction" ADD COLUMN "recurring_rule_id" uuid;--> statement-breakpoint
ALTER TABLE "recurring_rule" ADD CONSTRAINT "recurring_rule_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_rule" ADD CONSTRAINT "recurring_rule_category_fk" FOREIGN KEY ("user_id","category_id") REFERENCES "public"."category"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_rule" ADD CONSTRAINT "recurring_rule_account_fk" FOREIGN KEY ("user_id","account_id") REFERENCES "public"."financial_account"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_rule" ADD CONSTRAINT "recurring_rule_credit_card_fk" FOREIGN KEY ("user_id","credit_card_id") REFERENCES "public"."credit_card"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recurring_rule_due_idx" ON "recurring_rule" USING btree ("active","next_occurrence_date");--> statement-breakpoint
CREATE INDEX "recurring_rule_user_idx" ON "recurring_rule" USING btree ("user_id","next_occurrence_date");--> statement-breakpoint
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_recurring_rule_fk" FOREIGN KEY ("user_id","recurring_rule_id") REFERENCES "public"."recurring_rule"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "transaction_recurring_rule_date" ON "transaction" USING btree ("recurring_rule_id","date");