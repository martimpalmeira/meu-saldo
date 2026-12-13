CREATE TYPE "public"."invoice_status" AS ENUM('open', 'closed', 'paid');--> statement-breakpoint
CREATE TABLE "card_invoice" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"credit_card_id" uuid NOT NULL,
	"reference_month" varchar(7) NOT NULL,
	"closing_date" date NOT NULL,
	"due_date" date NOT NULL,
	"status" "invoice_status" DEFAULT 'open' NOT NULL,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "card_invoice_user_id_id" UNIQUE("user_id","id"),
	CONSTRAINT "card_invoice_user_card_id" UNIQUE("user_id","credit_card_id","id"),
	CONSTRAINT "card_invoice_card_month" UNIQUE("user_id","credit_card_id","reference_month"),
	CONSTRAINT "card_invoice_month" CHECK ("card_invoice"."reference_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "card_invoice_dates" CHECK ("card_invoice"."closing_date" <= "card_invoice"."due_date")
);
--> statement-breakpoint
ALTER TABLE "transaction" ADD COLUMN "invoice_id" uuid;--> statement-breakpoint
ALTER TABLE "transaction" ADD COLUMN "installment_group_id" uuid;--> statement-breakpoint
ALTER TABLE "transaction" ADD COLUMN "installment_number" smallint;--> statement-breakpoint
ALTER TABLE "transaction" ADD COLUMN "installment_total" smallint;--> statement-breakpoint
ALTER TABLE "card_invoice" ADD CONSTRAINT "card_invoice_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_invoice" ADD CONSTRAINT "card_invoice_card_fk" FOREIGN KEY ("user_id","credit_card_id") REFERENCES "public"."credit_card"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "card_invoice_user_due_idx" ON "card_invoice" USING btree ("user_id","due_date");--> statement-breakpoint
CREATE INDEX "card_invoice_status_closing_idx" ON "card_invoice" USING btree ("status","closing_date");--> statement-breakpoint
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_invoice_fk" FOREIGN KEY ("user_id","credit_card_id","invoice_id") REFERENCES "public"."card_invoice"("user_id","credit_card_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transaction_user_invoice_idx" ON "transaction" USING btree ("user_id","invoice_id");--> statement-breakpoint
CREATE INDEX "transaction_user_installment_idx" ON "transaction" USING btree ("user_id","installment_group_id");--> statement-breakpoint
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_card_invoice" CHECK (("transaction"."credit_card_id" IS NULL) = ("transaction"."invoice_id" IS NULL));--> statement-breakpoint
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_installments" CHECK (("transaction"."installment_group_id" IS NULL AND "transaction"."installment_number" IS NULL AND "transaction"."installment_total" IS NULL) OR ("transaction"."installment_group_id" IS NOT NULL AND "transaction"."installment_total" BETWEEN 2 AND 48 AND "transaction"."installment_number" BETWEEN 1 AND "transaction"."installment_total"));