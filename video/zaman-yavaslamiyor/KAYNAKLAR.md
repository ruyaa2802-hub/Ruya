# Zaman Yavaşlamıyor — 30 sn dikey belgesel (1080x1920, 30 fps)

`zaman_yavaslamiyor.mp4`: H.264 12 Mbps + AAC 256 kbps, -14 LUFS. Gömülü Türkçe altyazı; ayrıca `altyazi.srt`.

## Bilimsel dayanak
Stetson, C., Fiesta, M. P., & Eagleman, D. M. (2007). "Does time really slow down during a frightening event?"
*PLoS ONE* 2(12): e1295. Gönüllüler ~31 m'den bir güvenlik ağına serbest düşüş yaptı; bileklerindeki
"algısal kronometre"nin hızlı değişen rakamlarını düşüş sırasında okuyamadılar. Düşüşün süresini ise
geriye dönük olarak ~%36 daha uzun tahmin ettiler.

Not: Videodaki LED rakam sahnesi bu cihazın görsel bir yorumudur (`uretim/digits.py` ile üretildi);
gerçek deney görüntüsü değildir.

## Görüntü kaynakları (hepsi Pexels Lisansı, atıf zorunlu değil)
| Çekim | Pexels # |
|---|---|
| Ağır çekimde parçalanan şişe | 854406 |
| Karanlıkta yüz, göz | 6620873 |
| Duvar saati (yavaşlatıldı) | 1509518 |
| Cam zeminden aşağı bakan silüetler | 1826716 |
| Uçurum kenarı | 4651625 |
| Atlayan adam (kare enterpolasyonlu ağır çekim) | 6002038 |
| Su altında süzülen kadın | 6134576 |
| Dijital saat | 3580077 |
| Ağır çekim havai fişek | 12714597 |
| Göz bebeği yakın çekim | 7298016 |
| Karanlıkta erkek portresi (final) | 12377242 |

## Ses
- Anlatım: Kullanıcının ElevenLabs'te ürettiği ses; cümle araları hafifçe sıkılaştırıldı.
- Müzik ve efektler (saat tıkırtısı, kalp atışı, titreşim dokusu, düşüş sesi): `uretim/music.py` ile prosedürel üretim.
- Altyazı zamanlaması: yerel Whisper kelime zaman damgaları.
