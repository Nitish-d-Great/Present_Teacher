CREATE TABLE "batch_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"joined_on" date,
	"left_on" date NOT NULL
);
--> statement-breakpoint
ALTER TABLE "batch_students" ADD COLUMN "joined_on" date;--> statement-breakpoint
ALTER TABLE "batch_history" ADD CONSTRAINT "batch_history_batch_id_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_history" ADD CONSTRAINT "batch_history_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "batch_history_student_idx" ON "batch_history" USING btree ("student_id");