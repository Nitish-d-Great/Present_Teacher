ALTER TABLE "parent_links" ADD COLUMN "consent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "permission_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "permission_by" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "terms_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_permission_by_users_id_fk" FOREIGN KEY ("permission_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;