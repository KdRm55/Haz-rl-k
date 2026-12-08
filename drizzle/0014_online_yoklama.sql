CREATE TABLE "online_hatalar" (
	"yoklama_id" integer NOT NULL,
	"saat" integer NOT NULL,
	"no" text NOT NULL,
	"sayi" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "online_hatalar_yoklama_id_saat_no_pk" PRIMARY KEY("yoklama_id","saat","no")
);
--> statement-breakpoint
ALTER TABLE "online_hatalar" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "online_katilimlar" (
	"yoklama_id" integer NOT NULL,
	"saat" integer NOT NULL,
	"no" text NOT NULL,
	"zaman" timestamp with time zone DEFAULT now() NOT NULL,
	"yazi" jsonb NOT NULL,
	"cihaz" text DEFAULT '' NOT NULL,
	"gec" boolean DEFAULT false NOT NULL,
	CONSTRAINT "online_katilimlar_yoklama_id_saat_no_pk" PRIMARY KEY("yoklama_id","saat","no")
);
--> statement-breakpoint
ALTER TABLE "online_katilimlar" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "online_yoklamalar" (
	"id" serial PRIMARY KEY NOT NULL,
	"anahtar" text NOT NULL,
	"tarih" text NOT NULL,
	"saat" text DEFAULT '' NOT NULL,
	"ders" text NOT NULL,
	"sinif" text NOT NULL,
	"hoca" text DEFAULT '' NOT NULL,
	"tur" text DEFAULT 'Program' NOT NULL,
	"gizli" text NOT NULL,
	"pencereler" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"kapandi" boolean DEFAULT false NOT NULL,
	"olusturan" text DEFAULT '' NOT NULL,
	"zaman" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "online_yoklamalar_anahtar_unique" UNIQUE("anahtar")
);
--> statement-breakpoint
ALTER TABLE "online_yoklamalar" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "online_hatalar" ADD CONSTRAINT "online_hatalar_yoklama_id_online_yoklamalar_id_fk" FOREIGN KEY ("yoklama_id") REFERENCES "public"."online_yoklamalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "online_katilimlar" ADD CONSTRAINT "online_katilimlar_yoklama_id_online_yoklamalar_id_fk" FOREIGN KEY ("yoklama_id") REFERENCES "public"."online_yoklamalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "online_katilimlar_no_idx" ON "online_katilimlar" USING btree ("no");--> statement-breakpoint
CREATE INDEX "online_yoklamalar_tarih_idx" ON "online_yoklamalar" USING btree ("tarih");