SET LOCAL lock_timeout = '5s';--> statement-breakpoint
SET LOCAL statement_timeout = '30s';--> statement-breakpoint
CREATE TYPE "public"."item_type" AS ENUM('Reference', 'Recipe', 'Reusable Part', 'Principle', 'Note');--> statement-breakpoint
CREATE TYPE "public"."item_lifecycle" AS ENUM('active', 'archived', 'trashed');--> statement-breakpoint
CREATE TYPE "public"."item_maturity" AS ENUM('raw', 'reviewed');--> statement-breakpoint
CREATE TYPE "public"."item_stance" AS ENUM('unspecified', 'inspiration', 'preference', 'rule', 'alternative', 'avoid');--> statement-breakpoint
CREATE TYPE "public"."item_validity" AS ENUM('unspecified', 'verified', 'needs-reverification', 'deprecated');--> statement-breakpoint
CREATE TABLE "item" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"title" text NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"item_type" "item_type",
	"stance" "item_stance" DEFAULT 'unspecified' NOT NULL,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"lifecycle" "item_lifecycle" DEFAULT 'active' NOT NULL,
	"maturity" "item_maturity" DEFAULT 'raw' NOT NULL,
	"validity" "item_validity" DEFAULT 'unspecified' NOT NULL,
	"origin" text DEFAULT 'user' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "item_content" (
	"id" uuid PRIMARY KEY NOT NULL,
	"item_id" uuid NOT NULL,
	"position" bigint NOT NULL,
	"content" jsonb NOT NULL,
	"asset_id" uuid,
	CONSTRAINT "item_content_position" UNIQUE("item_id","position")
);
--> statement-breakpoint
CREATE TABLE "item_source" (
	"id" uuid PRIMARY KEY NOT NULL,
	"item_id" uuid NOT NULL,
	"url" text,
	"normalized_url" text,
	"project" text,
	"commit" text,
	"document" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "membership" (
	"item_id" uuid NOT NULL,
	"collection_id" uuid NOT NULL,
	CONSTRAINT "membership_item_id_collection_id_pk" PRIMARY KEY("item_id","collection_id")
);
--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN "sha256" text;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN "media_type" text;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN "encoding" text;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN "width" bigint;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN "height" bigint;--> statement-breakpoint
ALTER TABLE "item" ADD CONSTRAINT "item_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_content" ADD CONSTRAINT "item_content_item_id_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_content" ADD CONSTRAINT "item_content_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."asset"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_source" ADD CONSTRAINT "item_source_item_id_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership" ADD CONSTRAINT "membership_item_id_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership" ADD CONSTRAINT "membership_collection_id_collection_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collection"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "item_source_normalized_url_idx" ON "item_source" USING hash ("normalized_url");