CREATE TABLE "shopify_app" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "shopify_app_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"app_id" text NOT NULL,
	"name" text NOT NULL,
	"api_key" text NOT NULL,
	"api_secret_enc" text NOT NULL,
	"scopes" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shopify_app_app_id_unique" UNIQUE("app_id")
);
--> statement-breakpoint
ALTER TABLE "session" DROP CONSTRAINT "session_shop_unique";--> statement-breakpoint
DROP INDEX "session_id_idx";--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "app_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "session" DROP CONSTRAINT "session_pkey";--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_app_id_shop_pk" PRIMARY KEY("app_id","shop");--> statement-breakpoint
CREATE INDEX "shopify_app_app_id_idx" ON "shopify_app" USING btree ("app_id");--> statement-breakpoint
CREATE INDEX "session_app_id_idx" ON "session" USING btree ("app_id");
