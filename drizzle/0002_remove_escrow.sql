DROP TABLE "escrows" CASCADE;--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "type" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."notification_type";--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('new_project', 'new_quote', 'new_message', 'quote_studied', 'quote_accepted', 'subscription', 'commission', 'review', 'dispute', 'referral', 'system');--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "type" SET DATA TYPE "public"."notification_type" USING "type"::"public"."notification_type";--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "kind" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "kind" SET DEFAULT 'subscription'::text;--> statement-breakpoint
DROP TYPE "public"."payment_kind";--> statement-breakpoint
CREATE TYPE "public"."payment_kind" AS ENUM('subscription', 'commission', 'referral');--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "kind" SET DEFAULT 'subscription'::"public"."payment_kind";--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "kind" SET DATA TYPE "public"."payment_kind" USING "kind"::"public"."payment_kind";--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "completed_at" timestamp with time zone;--> statement-breakpoint
DROP TYPE "public"."escrow_status";