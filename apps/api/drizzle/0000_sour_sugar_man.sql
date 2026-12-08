CREATE TYPE "public"."difficulty" AS ENUM('easy', 'medium', 'hard');--> statement-breakpoint
CREATE TYPE "public"."generation_stage" AS ENUM('fetching_context', 'llm_generating', 'validating_media', 'saving');--> statement-breakpoint
CREATE TYPE "public"."quiz_format" AS ENUM('fact_quiz', 'visual_guess', 'true_false', 'deep_lore', 'archetype_test');--> statement-breakpoint
CREATE TYPE "public"."quiz_mechanic" AS ENUM('single_choice', 'media_guess', 'personality_match');--> statement-breakpoint
CREATE TYPE "public"."quiz_status" AS ENUM('generating', 'error', 'draft', 'in_review', 'ready');--> statement-breakpoint
CREATE TYPE "public"."source_material_kind" AS ENUM('text', 'image');--> statement-breakpoint
CREATE TABLE "adaptation_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"changed_field" varchar(128) NOT NULL,
	"old_value" text,
	"new_value" text,
	"reason" varchar(32) DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "adaptation_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(128) NOT NULL,
	"preferred_difficulty" "difficulty" DEFAULT 'medium' NOT NULL,
	"max_question_length" integer DEFAULT 200 NOT NULL,
	"tone_style" varchar(64) DEFAULT 'neutral' NOT NULL,
	"custom_instruction" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quiz_id" uuid NOT NULL,
	"text" text NOT NULL,
	"options" jsonb NOT NULL,
	"correct_option" integer,
	"archetype_weights" jsonb,
	"difficulty" "difficulty" DEFAULT 'medium' NOT NULL,
	"media_url" text,
	"explanation" text,
	"source_material_id" uuid,
	"source_quote" text,
	"is_verified" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quiz_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quiz_id" uuid NOT NULL,
	"answers" jsonb NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"difficulty_trace" jsonb NOT NULL,
	"result" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quizzes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"topic_id" uuid NOT NULL,
	"format" "quiz_format" NOT NULL,
	"mechanic" "quiz_mechanic" NOT NULL,
	"status" "quiz_status" DEFAULT 'generating' NOT NULL,
	"generation_stage" "generation_stage",
	"failed_stage" "generation_stage",
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_materials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"topic_id" uuid NOT NULL,
	"kind" "source_material_kind" DEFAULT 'text' NOT NULL,
	"content" text NOT NULL,
	"source_url" text NOT NULL,
	"image_url" text,
	"license" varchar(256),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "topics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(512) NOT NULL,
	"subreddit" varchar(128) NOT NULL,
	"upvotes" integer DEFAULT 0 NOT NULL,
	"comments" integer DEFAULT 0 NOT NULL,
	"post_url" text NOT NULL,
	"hours_ago" integer DEFAULT 0 NOT NULL,
	"trend_score" integer DEFAULT 0 NOT NULL,
	"image_url" text,
	"discovered_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "adaptation_logs" ADD CONSTRAINT "adaptation_logs_profile_id_adaptation_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."adaptation_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_quiz_id_quizzes_id_fk" FOREIGN KEY ("quiz_id") REFERENCES "public"."quizzes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_source_material_id_source_materials_id_fk" FOREIGN KEY ("source_material_id") REFERENCES "public"."source_materials"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_quiz_id_quizzes_id_fk" FOREIGN KEY ("quiz_id") REFERENCES "public"."quizzes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_materials" ADD CONSTRAINT "source_materials_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;