CREATE TABLE "odev_notlari" (
	"odev_id" integer NOT NULL,
	"no" text NOT NULL,
	"deger" text NOT NULL,
	"zaman" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "odev_notlari_odev_id_no_pk" PRIMARY KEY("odev_id","no")
);
--> statement-breakpoint
ALTER TABLE "odev_notlari" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "odevler" (
	"id" serial PRIMARY KEY NOT NULL,
	"ders" text NOT NULL,
	"sinif" text NOT NULL,
	"baslik" text NOT NULL,
	"tarih" text DEFAULT '' NOT NULL,
	"tur" text DEFAULT 'not' NOT NULL,
	"max" integer DEFAULT 100 NOT NULL,
	"olusturan" text DEFAULT '' NOT NULL,
	"olusturma" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "odevler" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "odev_notlari" ADD CONSTRAINT "odev_notlari_odev_id_odevler_id_fk" FOREIGN KEY ("odev_id") REFERENCES "public"."odevler"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "odev_notlari_no_idx" ON "odev_notlari" USING btree ("no");--> statement-breakpoint
CREATE INDEX "odevler_ders_sinif_idx" ON "odevler" USING btree ("ders","sinif");