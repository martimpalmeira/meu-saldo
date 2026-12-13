CREATE TYPE "public"."account_type" AS ENUM('checking', 'savings', 'cash', 'investment', 'other');--> statement-breakpoint
CREATE TYPE "public"."budget_group" AS ENUM('essentials', 'lifestyle', 'savings');--> statement-breakpoint
CREATE TYPE "public"."category_kind" AS ENUM('expense', 'income');--> statement-breakpoint
CREATE TYPE "public"."theme_preference" AS ENUM('light', 'dark', 'system');--> statement-breakpoint
ALTER TYPE "public"."audit_event" ADD VALUE 'email_change_requested' BEFORE 'data_exported';--> statement-breakpoint
CREATE TABLE "category" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" "category_kind" NOT NULL,
	"icon" text NOT NULL,
	"color" smallint NOT NULL,
	"parent_id" uuid,
	"budget_group" "budget_group",
	"sort_order" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "category_user_id_id" UNIQUE("user_id","id"),
	CONSTRAINT "category_not_own_parent" CHECK ("category"."parent_id" IS NULL OR "category"."parent_id" <> "category"."id"),
	CONSTRAINT "category_budget_group_expense_only" CHECK ("category"."kind" = 'expense' OR "category"."budget_group" IS NULL),
	CONSTRAINT "category_color" CHECK ("category"."color" BETWEEN 1 AND 12)
);
--> statement-breakpoint
CREATE TABLE "credit_card" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"limit_cents" bigint NOT NULL,
	"closing_day" smallint NOT NULL,
	"due_day" smallint NOT NULL,
	"default_payment_account_id" uuid,
	"color" smallint NOT NULL,
	"icon" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "credit_card_user_id_id" UNIQUE("user_id","id"),
	CONSTRAINT "credit_card_closing_day" CHECK ("credit_card"."closing_day" BETWEEN 1 AND 31),
	CONSTRAINT "credit_card_due_day" CHECK ("credit_card"."due_day" BETWEEN 1 AND 31),
	CONSTRAINT "credit_card_limit" CHECK ("credit_card"."limit_cents" >= 0),
	CONSTRAINT "credit_card_color" CHECK ("credit_card"."color" BETWEEN 1 AND 12)
);
--> statement-breakpoint
CREATE TABLE "financial_account" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" "account_type" NOT NULL,
	"initial_balance_cents" bigint DEFAULT 0 NOT NULL,
	"color" smallint NOT NULL,
	"icon" text NOT NULL,
	"include_in_total" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "financial_account_user_id_id" UNIQUE("user_id","id"),
	CONSTRAINT "financial_account_color" CHECK ("financial_account"."color" BETWEEN 1 AND 12)
);
--> statement-breakpoint
CREATE TABLE "user_preferences" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"currency" text DEFAULT 'BRL' NOT NULL,
	"locale" text DEFAULT 'pt-BR' NOT NULL,
	"timezone" text DEFAULT 'America/Sao_Paulo' NOT NULL,
	"theme" "theme_preference" DEFAULT 'system' NOT NULL,
	"week_starts_on" smallint DEFAULT 0 NOT NULL,
	"onboarding_step" smallint DEFAULT 0 NOT NULL,
	"onboarding_completed_at" timestamp with time zone,
	"monthly_income_cents" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_preferences_week_starts_on" CHECK ("user_preferences"."week_starts_on" IN (0, 1)),
	CONSTRAINT "user_preferences_onboarding_step" CHECK ("user_preferences"."onboarding_step" BETWEEN 0 AND 6),
	CONSTRAINT "user_preferences_income_positive" CHECK ("user_preferences"."monthly_income_cents" IS NULL OR "user_preferences"."monthly_income_cents" >= 0)
);
--> statement-breakpoint
ALTER TABLE "category" ADD CONSTRAINT "category_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "category" ADD CONSTRAINT "category_parent_fk" FOREIGN KEY ("user_id","parent_id") REFERENCES "public"."category"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_card" ADD CONSTRAINT "credit_card_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_card" ADD CONSTRAINT "credit_card_payment_account_fk" FOREIGN KEY ("user_id","default_payment_account_id") REFERENCES "public"."financial_account"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_account" ADD CONSTRAINT "financial_account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "category_user_kind_sort_idx" ON "category" USING btree ("user_id","kind","sort_order");--> statement-breakpoint
CREATE INDEX "category_user_parent_idx" ON "category" USING btree ("user_id","parent_id");--> statement-breakpoint
CREATE INDEX "credit_card_user_sort_idx" ON "credit_card" USING btree ("user_id","sort_order");--> statement-breakpoint
CREATE INDEX "financial_account_user_sort_idx" ON "financial_account" USING btree ("user_id","sort_order");