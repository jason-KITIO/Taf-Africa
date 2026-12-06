CREATE TYPE "public"."commission_status" AS ENUM('due', 'paid', 'waived');--> statement-breakpoint
CREATE TABLE "commissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" text NOT NULL,
	"quote_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"freelance_id" text NOT NULL,
	"client_id" text NOT NULL,
	"mission_amount" integer NOT NULL,
	"rate_bps" integer DEFAULT 400 NOT NULL,
	"amount" integer NOT NULL,
	"currency" text DEFAULT 'XAF' NOT NULL,
	"status" "commission_status" DEFAULT 'due' NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"reminders_sent" integer DEFAULT 0 NOT NULL,
	"last_reminder_at" timestamp with time zone,
	"paid_at" timestamp with time zone,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "commissions_number_unique" UNIQUE("number"),
	CONSTRAINT "commissions_quote_id_unique" UNIQUE("quote_id")
);
--> statement-breakpoint
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_freelance_id_user_id_fk" FOREIGN KEY ("freelance_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_client_id_user_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "commissions_freelance_idx" ON "commissions" USING btree ("freelance_id","status");--> statement-breakpoint
CREATE INDEX "commissions_status_due_idx" ON "commissions" USING btree ("status","due_at");