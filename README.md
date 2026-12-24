# macOS Web

![macOS Web, açık tema](docs/screenshot.png)

[Türkçe](#türkçe) · [English](#english)

## Türkçe

macOS Tahoe'nun Liquid Glass görünümünü tarayıcıya taşıyan bir masaüstü. Pencereleri sürükleyip
boyutlandırabilir, Dock'tan uygulama açabilir, Finder'da dosya taşıyabilir, Terminal'de komut çalıştırabilirsin.
Dosyalar, notlar ve ayarlar tarayıcıda saklanır, sayfayı yenileyince kaybolmaz.

İçinde Finder, Safari, Mail, Messages, Phone, Photos, Maps, Calendar, Reminders, Contacts, Notes, Journal, Music,
Games, Terminal, TextEdit, Preview, Calculator, Activity Monitor, App Store ve System Settings var. Clock, Weather
ve Stickies App Store'dan kuruluyor.

Tahoe ile gelenler:

- **Spotlight** dört moda ayrılıyor: Apps (Launchpad'in yerini aldı), Files, Actions ve Clipboard. Mesaj göndermek,
  zamanlayıcı kurmak veya not açmak için uygulamaya girmek gerekmiyor; `sm` gibi kısa tuşlar (Quick Keys) yeterli.
  Modlar arasında ⌘1–4 ile geçilir. Windows ve Linux'ta bunun yerine Alt+1–4 kullan.
- **Control Center** düzenlenebiliyor: kontrol ekle, çıkar, sırala, boyutunu değiştir veya menü çubuğuna taşı.
- **Görünüm**: simgeler Default, Dark, Clear veya Tinted olabiliyor; camın Clear ve Tinted hâli, klasör rengi ve
  vurgu rengi ayarlanıyor. Her klasöre ayrıca renk ve emoji verilebiliyor (sağ tık → Customize Folder).
- **Canlı Etkinlikler**: süren arama ve zamanlayıcı menü çubuğunda görünüyor.

Mission Control, Spaces, Stage Manager, bildirimler, widget'lar ve ⌘Tab da çalışıyor. Dock'taki uygulamalar
sürüklenerek sıralanıyor. Bir ikona sağ tıklayınca pencere listesi, Options, Hide ve Quit içeren menü açılıyor.

Apple'a ait hiçbir dosya kullanılmadı. İkonlar, duvar kâğıtları (dalgalar ve dağ manzarası dahil) ve logo bu proje
için kodla çizildi. Logo Apple'ı andırıyor ama ısırığı olmayan sade bir meyve silueti.

### Çalıştırma

[Bun](https://bun.sh) gerekli.

```bash
bun install
bun dev          # geliştirme sunucusu
bun run build    # dist/ klasörüne production çıktısı
bun test
docker compose up -d --build  # → localhost:8080
```

Giriş ekranında herhangi bir şifre olur, Enter'a basman yeterli.

### Yeni uygulama eklemek

`src/apps/` altına bir bileşen yaz, `src/os/apps.ts` içindeki `APPS` listesine bir kayıt ekle. Dock,
Spotlight ve menü çubuğu uygulamayı kendiliğinden görür. İkonu `src/ui/AppIcons.tsx` içine bir SVG bileşeni olarak
ekleyebilirsin.

### Bilmen gerekenler

- Çoğu site iframe içinde açılmayı reddettiği için Safari'de her sayfa açılmaz. Her sayfada "yeni sekmede aç"
  bağlantısı var.
- Aramalar, mesajlar, e-postalar, Wi-Fi ağları ve Bluetooth aygıtları simülasyon. Hiçbir yere arama yapılmıyor
  veya ileti gönderilmiyor.
- Clipboard geçmişi yalnızca bu masaüstünde kopyalanan metni tutuyor ve tarayıcıda kalıyor. Şifre alanları
  kaydedilmiyor. Süresi System Settings → Spotlight'tan ayarlanıyor, istenirse kapatılıyor.
- Windows ve Linux'ta ⌘ yerine Ctrl kullanılıyor. Ctrl+W gibi tarayıcının kendine ayırdığı kısayollar sayfaya
  ulaşmıyor; bu komutlar menüden çalışıyor.
- Camdaki kırılma efekti yalnızca Chromium tabanlı tarayıcılarda (Chrome, Edge, Arc) görünüyor. Diğer
  tarayıcılarda cam düz bulanıklıkla çiziliyor.
- Hava durumu widget'ı verisini [Open-Meteo](https://open-meteo.com)'dan alıyor. Konum izni istemiyor; şehri saat
  diliminden tahmin ediyor (ör. `Europe/Istanbul` → Istanbul) ve yalnızca o şehrin adını gönderiyor. İnternet yoksa
  widget görünmüyor.
- Masaüstü için tasarlandı, telefonda kullanışlı değil.

## English

A desktop in the browser that recreates macOS Tahoe and its Liquid Glass look. You can drag and resize windows,
launch apps from the Dock, move files around in Finder and run commands in Terminal. Files, notes and settings are
saved in the browser, so a reload doesn't wipe them.

It ships with Finder, Safari, Mail, Messages, Phone, Photos, Maps, Calendar, Reminders, Contacts, Notes, Journal,
Music, Games, Terminal, TextEdit, Preview, Calculator, Activity Monitor, App Store and System Settings. Clock,
Weather and Stickies install from the App Store.

What Tahoe brings:

- **Spotlight** has four modes: Apps (which replaces Launchpad), Files, Actions and Clipboard. You can send a
  message, start a timer or create a note without opening the app, or type a short Quick Key such as `sm`. ⌘1–4
  switches modes. On Windows and Linux, use Alt+1–4 instead.
- **Control Center** can be edited: add, remove, reorder and resize controls, or keep one in the menu bar.
- **Appearance**: icons can be Default, Dark, Clear or Tinted, and you can set Clear or Tinted glass, the folder
  colour and the highlight colour. Each folder can also have its own colour and emoji (right-click → Customize
  Folder).
- **Live Activities**: a running call or timer stays visible in the menu bar.

Mission Control, Spaces, Stage Manager, notifications, widgets and ⌘Tab work too. Drag apps along the Dock to
reorder them, or right-click one for its windows, Options, Hide and Quit.

No Apple assets are used. The icons, the wallpapers (waves and mountains included) and the logo are drawn in code
for this project. The logo nods to Apple's but is a plain fruit silhouette with no bite.

### Running it

You need [Bun](https://bun.sh).

```bash
bun install
bun dev          # dev server
bun run build    # production build in dist/
bun test
docker compose up -d --build  # → localhost:8080
```

Any password works on the login screen, just press Enter.

### Adding an app

Write a component in `src/apps/` and add one entry to the `APPS` list in `src/os/apps.ts`. The Dock,
Spotlight and the menu bar pick it up on their own. Its icon goes in `src/ui/AppIcons.tsx` as an SVG component.

### Good to know

- Safari can't show every site, because most of them refuse to load inside an iframe. Each page has an "open in
  new tab" link.
- Calls, messages, mail, Wi-Fi networks and Bluetooth devices are simulated. Nothing is dialled or sent anywhere.
- Clipboard history only keeps text copied on this desktop, and it stays in your browser. Password fields are never
  recorded. Change how long it is kept, or turn it off, in System Settings → Spotlight.
- On Windows and Linux, Ctrl stands in for ⌘. Shortcuts the browser reserves for itself, like Ctrl+W, never reach
  the page; those commands still work from the menus.
- The glass refraction effect only shows up in Chromium browsers (Chrome, Edge, Arc). Elsewhere the glass falls
  back to a plain blur.
- The weather widget gets its data from [Open-Meteo](https://open-meteo.com). It never asks for your location; it
  guesses the city from your time zone (e.g. `Europe/Istanbul` → Istanbul) and sends only that city's name. When
  you're offline, the widget simply doesn't show.
- It's built for desktop screens, not phones.

![macOS Web, dark mode](docs/screenshot-dark.png)
