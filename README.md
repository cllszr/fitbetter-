# FitBetter

Öğünleri fotoğraf, yazı veya sesle kaydeden, kalori ve makro takibi yapan Türkçe web uygulaması.

## Çalıştırma

Node.js 22 veya üstü gerekir.

```
npm install
npm start
```

Ardından http://localhost:3000 adresini açın.

## Yapay zekâyı açma

Fotoğraf/yazı analizi, öğün önerileri ve koç için Claude API anahtarı gerekir. Kullanım ücretlidir.

1. https://platform.claude.com adresinde hesap açın, kredi yükleyin ve bir API anahtarı oluşturun.
2. `.env.example` dosyasını `.env` adıyla kopyalayıp anahtarı `ANTHROPIC_API_KEY=` satırına yazın.
3. Uygulamayı yeniden başlatın.

`.env` dosyasını kimseyle paylaşmayın. Model, port ve saatlik istek sınırı da bu dosyadan değişir.

## Telefondan açma

`.env` içine `HOST=0.0.0.0` ekleyin ve aynı Wi-Fi'daki telefondan `http://BILGISAYAR-IP:3000` adresine gidin.
Sesle giriş, çevrimdışı açılış ve uygulama olarak yükleme HTTPS ister; bu adreste çalışmaz.

Uygulamada kullanıcı girişi yoktur. Adrese ulaşan herkes yapay zekâ kredinizi kullanabilir, bu yüzden giriş eklemeden internete açmayın.

## GitHub Pages

`main` dalına her gönderimde `public/` klasörü otomatik yayınlanır. Depoda bir kez Settings > Pages > Source: **GitHub Actions** seçilmelidir.
Bu sürümde sunucu olmadığı için fotoğraf analizi, yazıyla analiz ve koç kapalıdır. API anahtarını asla `public/` içine koymayın.

## Dosyalar

| Dosya | Görevi |
|---|---|
| `server.js` | Web sunucusu ve API adresleri |
| `ai.js` | Claude istekleri ve yönergeleri |
| `public/app.js` | Ekranlar |
| `public/logic.js` | Hedef, makro, seri ve arama hesapları |
| `public/meals.js` | Hazır öğünler ve hedef kiloya göre otomatik öneri |
| `public/foods.js` | Besin listesi (yaklaşık değerler) |
| `test/` | Testler: `npm test` |

Kayıtlar tarayıcının yerel deposunda tutulur; sunucuda veritabanı yoktur.
