ALTER TABLE "commissions" ALTER COLUMN "currency" SET DEFAULT 'EUR';--> statement-breakpoint
ALTER TABLE "freelance_profiles" ALTER COLUMN "rate_currency" SET DEFAULT 'EUR';--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "currency" SET DEFAULT 'EUR';--> statement-breakpoint
ALTER TABLE "quotes" ALTER COLUMN "currency" SET DEFAULT 'EUR';--> statement-breakpoint
-- Données existantes : les montants en FCFA (XAF) passent en euros à la parité fixe 1 € = 655,957 FCFA.
UPDATE "projects" SET "budget_min" = round("budget_min" / 655.957), "budget_max" = round("budget_max" / 655.957), "currency" = 'EUR' WHERE "currency" = 'XAF';--> statement-breakpoint
UPDATE "quotes" SET "price" = round("price" / 655.957), "currency" = 'EUR' WHERE "currency" = 'XAF';--> statement-breakpoint
UPDATE "freelance_profiles" SET "daily_rate" = round("daily_rate" / 655.957), "rate_currency" = 'EUR' WHERE "rate_currency" = 'XAF' AND "daily_rate" IS NOT NULL;--> statement-breakpoint
UPDATE "freelance_profiles" SET "rate_currency" = 'EUR' WHERE "rate_currency" = 'XAF';--> statement-breakpoint
UPDATE "commissions" SET "mission_amount" = round("mission_amount" / 655.957), "amount" = round("amount" / 655.957), "currency" = 'EUR' WHERE "currency" = 'XAF' AND "status" = 'due';
