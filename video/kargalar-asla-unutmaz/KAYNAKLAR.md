# Kargalar Asla Unutmaz — 30 sn dikey belgesel (1080x1920, 30 fps)

`kargalar_asla_unutmaz.mp4`: H.264 12 Mbps + AAC 256 kbps, -14 LUFS (sosyal medya standardı).

## Görüntü kaynakları (tamamı ücretsiz lisanslı gerçek çekimler)

| Sahne | Çekim | Kaynak | Lisans |
|---|---|---|---|
| S1 | Şehir silüeti üstünde uçan karga | Pexels #5351162 | Pexels Lisansı |
| S1, S5 | Korkulukta / lambada oturan ekin kargası | Pexels #3839326 | Pexels Lisansı |
| S2 | Erkek yüzü yakın çekim | Pexels #9902186 | Pexels Lisansı |
| S2, S3 | Dalda Amerikan kargası (4K), ötüş anı | Wikimedia Commons, "20240204 american crow 646.webm", Paul Danese | **CC BY-SA 4.0** |
| S2 | Karanlık sokakta yürüyen kişi (karganın bakış açısı) | Pexels #3795117 | Pexels Lisansı |
| S3 | Ağaç dallarında karga sürüsü | Pexels #6351356 | Pexels Lisansı |
| S4 | Gece yürüyen adam | Pexels #7062382 | Pexels Lisansı |
| S4 | Ağaç gövdesinden kalkan karga | Pexels #6137742 | Pexels Lisansı |
| S4 | Gece şehir, yürüyen kişi | Pexels #3226454 | Pexels Lisansı |
| S5 | Yağmurlu gecede sokak lambaları (arka plan) | Pexels #4323285 | Pexels Lisansı |

**CC BY-SA 4.0 gereği:** Videoyu yayınlarken açıklamaya şunu ekleyin:
"Karga çekimi: Paul Danese, Wikimedia Commons, CC BY-SA 4.0."

## Ses
- Anlatım: Kullanıcının ElevenLabs'te ürettiği ses; cümlelere bölünüp sahnelere yerleştirildi.
- Altyazı: Videoya gömülü (Inter, kelime zamanları yerel Whisper ile çıkarıldı). Ayrıca `altyazi.srt` olarak da mevcut.
- Karga sesleri: Commons çekiminin kendi orijinal sesi (S3'teki alarm ötüşü görüntüyle senkron).
- Yağmur ve sürü ambiyansı: ilgili Pexels kliplerinin kendi sesleri.
- Müzik, rüzgâr ve kanat sesleri: `uretim/music.py` ve `uretim/sfx.py` ile prosedürel olarak üretildi (telif yok).

## Fontlar
Cinzel ve Inter (SIL Open Font License), `@expo-google-fonts` npm paketlerinden.

## Yeniden üretme
`uretim/` içindeki betikler: `music.py` → `sfx.py` → `titles.py` → `render.py | ffmpeg` (pic.mp4) → `final.sh`.
S5 kompoziti `s5.py` ile yapılır (karga, bulutlu gökyüzünden ayrılıp yağmurlu sokak lambasına yerleştirilir).
