ALTER TABLE "sessions" ADD COLUMN "start_time" time;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "end_time" time;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "rescheduled_at" timestamp with time zone;