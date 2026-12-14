# Ece – Zara vs LCW (YouTube Shorts)

Hazır video: `out/ece-zara-vs-lcw.mp4` (1080x1920, 30 fps, ~53 sn, -14 LUFS).
Şu anki ses **geçici**: ücretsiz Microsoft Edge TTS, "Emel" sesi.

## Kendi sesinle yeniden üretmek
1. `script.json` içindeki metni oku (küçük sapmalar sorun değil). Telefon kaydı (m4a/mp3/wav) yeterli.
2. Dosyayı bu klasöre koy ve çalıştır:
   ```
   ./build.sh kayit.m4a
   ```
   Kayıt temizlenir (uğultu, gürültü, ses seviyesi), Whisper ile yazıya dökülür
   ve her kelimeye zaman verilir. Altyazılar, sahne geçişleri, efektler ve Ece'nin
   ağız hareketi senin konuşmana göre yeniden ayarlanır. Süre yaklaşık 2 dakika.

## Parçalar
| Dosya | Ne yapar |
|---|---|
| `script.json` | Konuşma metni, bölümler |
| `scene.html` | Tüm sahneler, altyazı, Ece animasyonu (tarayıcıda zamana göre çizilir) |
| `assets/ece.svg` | Ece karakteri |
| `tools/tts.py` | Geçici ses + kelime zamanları |
| `tools/align_voice.py` | Senin kaydın → kelime zamanları (faster-whisper, yerel, ücretsiz) |
| `tools/sfx.py` | Efektler ve fon müziği; sıfırdan sentezlenir, telif yok |
| `tools/render.js` | Kareleri Chromium ile çizer, ffmpeg ile kodlar |
| `tools/mix.py` | Ses + efekt + (konuşurken kısılan) müzik miksajı |

Gerekenler: Python 3 (`numpy`, `edge-tts`, `faster-whisper`), Node + Playwright, ffmpeg.

## Yayından önce kontrol
- 199 TL / 1.290 TL örnek fiyatlar; iki sitenin güncel basic tişört fiyatıyla değiştir (`script.json` ve `scene.html`).
- Inditex net kâr oranı (~%15) 2024 mali yılı; yeni rapor çıktıysa güncelle.
- LCW rakamı tahmin; ekranda "tahmin" ibaresi kalmalı.
