'use server';

import * as hoca from '@/lib/hoca';
import { sar } from '@/lib/islem-sonucu';
import type { TelafiGirdisi } from '@/lib/sirku-kurallari';
import * as oy from '@/lib/online-yoklama';
import * as yk from '@/lib/yoklama';

export async function baslangicIslemi() { return sar(() => hoca.hocaBaslangic()); }
export async function haftalikIslemi(teacher: string, hafta: string) { return sar(() => hoca.hocaHaftalik(String(teacher), String(hafta))); }
export async function topluIslemi(hafta: string) { return sar(() => hoca.topluHaftalik(String(hafta))); }
export async function telafiIslemi(teacher: string, veri: Record<string, TelafiGirdisi>) { return sar(() => hoca.telafi(String(teacher), veri)); }
export async function programIslemi(teacher: string) { return sar(() => hoca.hocaProgrami(String(teacher))); }

/* ---------- Yoklama (hoca ekranı ve yönetim panelindeki tarama ortak) ---------- */
export async function yoklamaHaftasiIslemi(teacher: string, hafta: string) { return sar(() => yk.yoklamaHaftasi(String(teacher), String(hafta))); }
export async function yoklamaGetirIslemi(o: yk.OturumGirdisi) { return sar(() => yk.yoklamaGetir(o)); }
export async function yoklamaKaydetIslemi(p: yk.KayitGirdisi) { return sar(() => yk.yoklamaKaydet(p)); }
export async function yoklamaSilIslemi(anahtar: string) { return sar(() => yk.yoklamaSil(String(anahtar))); }
export async function hocaYoklamaDokumuIslemi(teacher: string, bas: string, bit: string) { return sar(() => yk.hocaYoklamaDokumu(String(teacher), String(bas), String(bit))); }
export async function yoklamaExcelIslemi(teacher: string, sinif: string) { return sar(() => yk.yoklamaExcel(String(teacher), String(sinif))); }
export async function yoklamaOgrenciAraIslemi(q: string) { return sar(() => yk.yoklamaOgrenciAra(String(q))); }
export async function yoklamaOgrenciKayitlariIslemi(no: string) { return sar(() => yk.yoklamaOgrenciKayitlari(String(no))); }
export async function yoklamaOgrenciGuncelleIslemi(p: Parameters<typeof yk.yoklamaOgrenciGuncelle>[0]) { return sar(() => yk.yoklamaOgrenciGuncelle(p)); }
export async function evrakKaydetIslemi(sayfalar: yk.EvrakSayfasi[]) { return sar(() => yk.evrakKaydet(sayfalar)); }
export async function taramaHazirlaIslemi(numaralar: string[]) { return sar(() => yk.taramaHazirla(numaralar)); }
export async function taramaKaydetIslemi(kayitlar: (yk.KayitGirdisi & { evraklar?: string[] })[]) { return sar(() => yk.taramaKaydet(kayitlar)); }
export async function taramaGorselIslemi(no: string, dataUrl: string) { return sar(() => yk.taramaGorselKaydet(String(no), String(dataUrl))); }

/* Online yoklama */
export async function onlineAcIslemi(o: yk.OturumGirdisi) { return sar(() => oy.onlineAc(o)); }
export async function pencereBaslatIslemi(id: number, saat: number, dakika?: number) { return sar(() => oy.pencereBaslat(Number(id), Number(saat), dakika)); }
export async function pencereDegistirIslemi(id: number, ekDakika: number) { return sar(() => oy.pencereDegistir(Number(id), Number(ekDakika))); }
export async function onlineDurumIslemi(id: number) { return sar(() => oy.onlineDurum(Number(id))); }
export async function onlineGozdenIslemi(id: number) { return sar(() => oy.onlineGozden(Number(id))); }
export async function onlineKaydetIslemi(id: number, p: { yok1: string[]; yok2: string[]; oncekiSurum: number }) { return sar(() => oy.onlineKaydet(Number(id), p)); }
export async function onlineYaziGecmisiIslemi(no: string) { return sar(() => oy.onlineYaziGecmisi(String(no))); }
