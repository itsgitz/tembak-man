CREATE TABLE IF NOT EXISTS "score_limits" (
	"bucket" text PRIMARY KEY NOT NULL,
	"sends" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "scores" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "scores_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"run_key" uuid NOT NULL,
	"name" text NOT NULL,
	"score" integer NOT NULL,
	"hero" text NOT NULL,
	"stage" smallint NOT NULL,
	"won" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scores_run_key_key" UNIQUE("run_key"),
	CONSTRAINT "scores_name_check" CHECK ("scores"."name" ~ '^[A-Z]{3,8}$'),
	CONSTRAINT "scores_score_check" CHECK ("scores"."score" > 0)
);
--> statement-breakpoint
-- CREATE INDEX IF NOT EXISTS waits for open writes even when the index exists, so look first
DO $$ BEGIN
	IF to_regclass('public.scores_rank_idx') IS NULL THEN
		CREATE INDEX "scores_rank_idx" ON "scores" USING btree ("score" DESC NULLS FIRST,"created_at","id");
	END IF;
END $$;