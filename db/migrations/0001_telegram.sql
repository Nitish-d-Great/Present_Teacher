CREATE TABLE "parent_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"channel" text DEFAULT 'telegram' NOT NULL,
	"chat_id" text NOT NULL,
	"name" text,
	"active" boolean DEFAULT true NOT NULL,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "messages" ALTER COLUMN "to_phone" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "channel" text DEFAULT 'whatsapp' NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "to_chat_id" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "to_label" text;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "telegram_code" text;--> statement-breakpoint
ALTER TABLE "parent_links" ADD CONSTRAINT "parent_links_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "parent_links_unique" ON "parent_links" USING btree ("student_id","channel","chat_id");--> statement-breakpoint
CREATE INDEX "parent_links_chat_idx" ON "parent_links" USING btree ("chat_id");--> statement-breakpoint
CREATE INDEX "messages_status_idx" ON "messages" USING btree ("status");--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_telegram_code_unique" UNIQUE("telegram_code");