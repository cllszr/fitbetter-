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
Bu sürümde sunucu yoktur. Yapay zekâ, kullanıcının Ayarlar'da girdiği kendi API anahtarıyla doğrudan cihazından çalışır.
Anahtar yalnızca o cihazın tarayıcısında durur. **API anahtarını asla koda veya `public/` içine koymayın.**

`src/` değişirse `npm run build` çalıştırıp `public/lib/` içindeki dosyaları da gönderin.

## Dosyalar

| Dosya | Görevi |
|---|---|
| `server.js`, `ai.js` | İsteğe bağlı sunucu |
| `src/ai-core.js` | Claude yönergeleri, şemaları ve istekleri (sunucu ve tarayıcı ortak) |
| `src/browser-ai.js`, `src/barcode.js` | `public/lib/` içine derlenen parçalar |
| `public/app.js` | Ana ekranlar ve olaylar |
| `public/extras.js`, `charts.js`, `ui.js` | Plan, ölçü ve ayar kartları, grafikler, ortak yardımcılar |
| `public/logic.js` | Hedef, makro, seri ve arama hesapları |
| `public/plan.js` | Haftalık plan, hareket, meydan okuma, barkod ve hatırlatıcı hesapları |
| `public/meals.js`, `recipes.js` | Hazır öğünler, tarifler, öğün düzeni (ana/ara öğün sayısı) ve günlük öneriler |
| `public/body.js` | Kilo ve beden ölçülerinin geçmişi |
| `public/insights.js` | Tokluk puanı, gün sonu özeti, haftalık analiz, seri hedefi ve favoriler |
| `public/pantry.js` | Eldeki malzemelerle tarif eşleştirme ve alışveriş listesine ekleme |
| `public/foods.js` | Besin listesi (yaklaşık değerler); bulunmayanlar Open Food Facts aramasından kişisel listeye eklenir |
| `test/` | Testler: `npm test` |

Kayıtlar tarayıcının yerel deposunda tutulur; sunucuda veritabanı yoktur. Paketli ürün bilgileri [Open Food Facts](https://world.openfoodfacts.org) (ODbL) kaynağından gelir.
