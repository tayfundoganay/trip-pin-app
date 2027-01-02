import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { exifJpeg } from "../lib/__tests__/exifJpeg";

// Duman testi: giriş yapmadan (Supabase ayarsız, yerel mod) temel akış çalışıyor mu?
// pin ekle → seyahat oluştur → seyahatin Rota bölümü açılır.
test("giriş yapmadan pin ekle, seyahat oluştur, rota bölümünü aç", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // Dış servisler testi yavaşlatmasın ya da kırmasın: yer araması yalnızca uygulama içi şehir listesinden gelir,
  // harita karoları ve diğer dış istekler engellenir.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());

  await page.goto("./");

  // Giriş ekranı yok, uygulama doğrudan açılır.
  const tabs = page.locator("nav.tabs");
  await expect(tabs.getByRole("button", { name: /Pinlerim/ })).toBeVisible();

  // 1) Pin ekle: arama kutusuna şehir yaz, sonuçtan seç, onay kartında "Gittim" de.
  await page.getByRole("searchbox", { name: /Şehir, ülke veya yer ara/ }).fill("Roma");
  await page.locator(".search-results button", { hasText: "Roma" }).first().click();
  const confirm = page.locator(".pin-confirm");
  await expect(confirm).toContainText("Pin eklensin mi?");
  await expect(page.locator(".pin-row", { hasText: "Roma" })).toHaveCount(0);
  await confirm.getByRole("button", { name: /Gittim/ }).click();
  await expect(confirm).toHaveCount(0);
  await expect(page.locator(".pin-row", { hasText: "Roma" })).toBeVisible();

  // 2) Seyahat oluştur.
  await tabs.getByRole("button", { name: /Seyahatlerim/ }).click();
  await page.getByRole("button", { name: "+ Yeni seyahat ekle" }).click();
  const form = page.getByRole("dialog", { name: "Yeni seyahat ekle" });
  await expect(form).toBeVisible();
  await form.getByRole("button", { name: "Seyahati ekle" }).click();
  await expect(form).toBeHidden();
  await expect(page.locator(".trip-row", { hasText: "Yeni seyahat" })).toBeVisible();

  // 3) Rota bölümü açılır.
  const sections = page.getByRole("tablist", { name: "Seyahat bölümleri" });
  await expect(sections).toBeVisible();
  const routeTab = sections.getByRole("tab", { name: "Rota" });
  await routeTab.click();
  await expect(routeTab).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".route-ends")).toContainText("Başlangıç");

  // Yerel modda veriler tarayıcıda kalır: yenileyince pin hâlâ orada.
  await page.reload();
  await tabs.getByRole("button", { name: /Pinlerim/ }).click();
  await expect(page.locator(".pin-row", { hasText: "Roma" })).toBeVisible();

  expect(errors).toEqual([]);
});

// Arayüz kolaylıkları: silinen pin "Geri al" ile döner, sayaçlar listeyi süzer, "/" haritadaki aramaya odaklanır.
test("silinen pin geri alınır, sayaç listeyi süzer, / kısayolu", async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.addInitScript(() => {
    if (localStorage.getItem("e2e.seeded")) return;
    const at = new Date().toISOString();
    const pin = (id: string, name: string, status: string) => ({ id, name, lat: 41, lng: 29, status, country: "Türkiye", countryCode: "TR", createdAt: at });
    localStorage.setItem("tripPin.pins.v1", JSON.stringify([pin("a", "Bursa", "visited"), pin("b", "Mardin", "wishlist")]));
    localStorage.setItem("e2e.seeded", "1");
  });
  await page.goto("./");
  await expect(page.locator(".pin-row", { hasText: "Bursa" })).toBeVisible();

  // "gidilecek" sayacı listeyi yalnızca gidileceklere süzer.
  await page.locator(".stats .stat-btn", { hasText: "gidilecek" }).click();
  await expect(page.locator(".pin-row", { hasText: "Bursa" })).toHaveCount(0);
  await expect(page.locator(".pin-row", { hasText: "Mardin" })).toBeVisible();
  await page.locator(".stats .stat-btn", { hasText: "gidilecek" }).click();

  // Sil → Geri al.
  await page.locator(".pin-row", { hasText: "Bursa" }).click();
  await page.getByRole("button", { name: "Pini sil" }).click();
  await expect(page.locator(".pin-row", { hasText: "Bursa" })).toHaveCount(0);
  await page.locator(".undo-toast").getByRole("button", { name: "Geri al" }).click();
  await expect(page.locator(".pin-row", { hasText: "Bursa" })).toBeVisible();
  await expect(page.locator(".undo-toast")).toHaveCount(0);

  // "/" haritadaki aramaya odaklanır.
  await page.keyboard.press("/");
  await expect(page.getByRole("searchbox", { name: /Haritada ara/ })).toBeFocused();
});

// Aynı yer ikinci kez eklenirken uyarı çıkar; müze ayrı şehir sayılmaz.
test("zaten listede olan yer için uyarı ve şehir sayısı", async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.addInitScript(() => {
    const at = new Date().toISOString();
    const base = { status: "visited", country: "İtalya", countryCode: "IT", createdAt: at };
    localStorage.setItem(
      "tripPin.pins.v1",
      JSON.stringify([
        { ...base, id: "a", name: "Roma", category: "city", lat: 41.8919, lng: 12.5113 },
        { ...base, id: "b", name: "Kolezyum", category: "landmark", lat: 41.8902, lng: 12.4922 },
      ]),
    );
  });
  await page.goto("./");
  await page.getByRole("searchbox", { name: /Şehir, ülke veya yer ara/ }).fill("Roma");
  await page.locator(".search-results button", { hasText: "Roma" }).first().click();
  const dup = page.locator(".pin-confirm .msc-dup");
  await expect(dup).toContainText("zaten listende");
  await dup.getByRole("button", { name: "Pini aç" }).click();
  await expect(page.locator(".pin-list li.selected")).toContainText("Roma");

  await page.locator("nav.tabs").getByRole("button", { name: /İstatistik/ }).click();
  await expect(page.locator(".panel > .stats > div", { hasText: "şehir" }).locator("strong")).toHaveText("1");
});

// Haritada yakın pinler tek işarette toplanır; tek pine dokununca kart açılır, "Düzenle" listedeki formu açar.
test("pin kartı ve kümeleme", async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.addInitScript(() => {
    const base = { status: "wishlist", createdAt: new Date().toISOString() };
    localStorage.setItem(
      "tripPin.pins.v1",
      JSON.stringify([
        { ...base, id: "a", name: "Galata Kulesi", lat: 41.0256, lng: 28.9742, country: "Türkiye", countryCode: "TR" },
        { ...base, id: "b", name: "Ayasofya", lat: 41.0086, lng: 28.9802, country: "Türkiye", countryCode: "TR" },
        { ...base, id: "c", name: "Atina", lat: 37.98, lng: 23.73, note: "Akropolis", country: "Yunanistan", countryCode: "GR" },
      ]),
    );
  });
  await page.goto("./");
  await expect(page.locator(".pin-cluster")).toHaveText("2");
  await page.locator('.pin-marker[aria-label="Atina"]').click();
  const card = page.locator(".pin-card");
  await expect(card).toContainText("Akropolis");
  await expect(card.getByRole("link", { name: /Yol tarifi/ })).toHaveAttribute("href", /destination=37\.98/);
  await card.getByRole("button", { name: "✓ Gittim" }).click();
  await expect(card.locator(".pin-card-status")).toHaveText("Gittim");
  await card.getByRole("button", { name: /Düzenle/ }).click();
  await expect(card).toHaveCount(0);
  await expect(page.locator(".pin-list li.selected")).toContainText("Atina");
});

// Fotoğrafın konumundan pin önerilir, onaylanınca eklenir; pine puan verilir.
test("fotoğraf konumundan pin ve puan", async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.route(/nominatim.*reverse/, (route) =>
    route.fulfill({
      json: {
        name: "Ayasofya", display_name: "Ayasofya, Fatih, İstanbul", category: "tourism", type: "museum", lat: "41", lon: "28.9",
        address: { country: "Türkiye", country_code: "tr" },
      },
    }),
  );
  await page.goto("./");
  await page.getByRole("button", { name: /Fotoğrafların konumundan/ }).click();
  const modal = page.getByRole("dialog", { name: "Fotoğraflardan pin ekle" });
  await modal.locator('input[type="file"]').setInputFiles([
    { name: "a.jpg", mimeType: "image/jpeg", buffer: Buffer.from(exifJpeg(41.0086, 28.9802, "2026:09:12 10:00:00")) },
    { name: "b.jpg", mimeType: "image/jpeg", buffer: Buffer.from(exifJpeg(null, null)) },
  ]);
  await expect(modal).toContainText("1 fotoğrafta konum bilgisi yok");
  await expect(modal.getByLabel("Yer adı")).toHaveValue("Ayasofya");
  await modal.getByRole("button", { name: "1 pin ekle" }).click();
  await expect(modal).toHaveCount(0);
  const row = page.locator(".pin-row", { hasText: "Ayasofya" });
  await expect(row).toContainText("12 Eyl 2026");
  await row.click();
  await page.getByRole("button", { name: "4 yıldız" }).click();
  await expect(row).toContainText("★ 4");
});

// Birden çok pin birlikte seyahate bağlanır, silinir ve geri alınır; pin haritada taşınır.
test("toplu düzenleme ve pini taşıma", async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.addInitScript(() => {
    if (localStorage.getItem("e2e.seeded")) return;
    const at = new Date().toISOString();
    const pin = (id: string, name: string, lng: number) => ({ id, name, lat: 41, lng, status: "visited", createdAt: at });
    localStorage.setItem("tripPin.pins.v1", JSON.stringify([pin("a", "Bursa", 29), pin("b", "Mardin", 40), pin("c", "Sinop", 35)]));
    localStorage.setItem("tripPin.trips.v1", JSON.stringify([{ id: "t", title: "Anadolu", createdAt: at }]));
    localStorage.setItem("e2e.seeded", "1");
  });
  const pins = () => page.evaluate(() => JSON.parse(localStorage.getItem("tripPin.pins.v1")!) as { id: string; tripId?: string; lat: number }[]);
  await page.goto("./");
  await page.getByRole("button", { name: /Süz ve sırala/ }).click();
  await page.getByRole("button", { name: /Birden çok pin seç/ }).click();
  await page.locator(".pin-row", { hasText: "Bursa" }).click();
  await page.locator(".pin-row", { hasText: "Sinop" }).click();
  await page.getByLabel("Seçilenleri seyahate bağla").selectOption({ label: "Anadolu" });
  await expect.poll(async () => (await pins()).map((p) => p.tripId ?? "-")).toEqual(["t", "-", "t"]);

  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: /Süz ve sırala/ }).click();
  await page.getByRole("button", { name: /Birden çok pin seç/ }).click();
  await page.getByRole("button", { name: "Hepsini seç" }).click();
  await page.locator(".pick-bar").getByRole("button", { name: "Sil" }).click();
  await expect(page.locator(".pin-row")).toHaveCount(0);
  await page.locator(".undo-toast").getByRole("button", { name: "Geri al" }).click();
  await expect.poll(async () => (await pins()).map((p) => p.id)).toEqual(["a", "b", "c"]);

  await page.locator(".pin-row", { hasText: "Mardin" }).click();
  await page.getByRole("button", { name: /Haritada yerini değiştir/ }).click();
  const marker = page.locator(".pin-marker.moving");
  await page.waitForTimeout(1200); // harita pine uçar
  const box = (await marker.boundingBox())!;
  await page.mouse.move(box.x + 15, box.y + 15);
  await page.mouse.down();
  await page.mouse.move(box.x + 95, box.y - 65, { steps: 6 });
  await page.mouse.up();
  await page.locator(".pin-move").getByRole("button", { name: /Kaydet/ }).click();
  await expect.poll(async () => (await pins())[1].lat).toBeGreaterThan(41);
});

// KML dosyasındaki yerler pin olur; "Yakınımdakiler" en yakını üste alır.
test("dosyadan içe aktarma ve yakınımdakiler", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 48.85, longitude: 2.35 });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.goto("./");
  await page.getByRole("button", { name: /Profil/ }).first().click();
  await page.getByRole("button", { name: /Dosyadan içe aktar/ }).click();
  const modal = page.getByRole("dialog", { name: "Dosyadan içe aktar" });
  const mark = (name: string, at: string) => `<Placemark><name>${name}</name><description><![CDATA[Not<br>iki]]></description><Point><coordinates>${at},0</coordinates></Point></Placemark>`;
  const kml = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Harita</name>${mark("Roma", "12.5,41.9")}${mark("Lyon", "4.83,45.76")}<Placemark><name>Yol</name><LineString><coordinates>1,2 3,4</coordinates></LineString></Placemark></Document></kml>`;
  await modal.locator('input[type="file"]').setInputFiles({ name: "harita.kml", mimeType: "application/xml", buffer: Buffer.from(kml) });
  await expect(modal).toContainText("2 yer bulundu, konumu olmayan 1 kayıt atlanacak");
  await modal.getByRole("button", { name: /Gitmek istiyorum/ }).click();
  await modal.getByRole("button", { name: "Pinleri ekle" }).click();
  await expect(modal).toContainText("2 pin eklendi");
  await modal.getByRole("button", { name: "Kapat" }).last().click();

  await page.locator("nav.tabs").getByRole("button", { name: /Pinlerim/ }).click();
  await expect(page.locator(".pin-row", { hasText: "Roma" })).toContainText("İtalya");
  await page.getByRole("button", { name: /Süz ve sırala/ }).click();
  await page.getByRole("button", { name: /Yakınımdakiler/ }).click();
  await expect(page.locator(".pin-row").first()).toContainText(/Lyon.*39\d km/);
});

// İstatistik sekmesinden kazı-kazan dünya posteri açılır ve baskı dosyası olarak iner.
test("dünya posteri PDF ve PNG olarak iner", async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.addInitScript(() => {
    const base = { status: "visited", createdAt: new Date().toISOString() };
    localStorage.setItem(
      "tripPin.pins.v1",
      JSON.stringify([
        { ...base, id: "a", name: "Roma", lat: 41.89, lng: 12.51, country: "İtalya", countryCode: "IT" },
        { ...base, id: "b", name: "Valletta", lat: 35.9, lng: 14.51, country: "Malta", countryCode: "MT" },
      ]),
    );
  });
  await page.goto("./");
  await page.locator("nav.tabs").getByRole("button", { name: /İstatistik/ }).click();
  await page.getByRole("button", { name: "Posteri oluştur" }).click();
  const modal = page.getByRole("dialog", { name: "Kazı-kazan dünya posteri" });
  await expect(modal.getByRole("img", { name: /2 ülke, 1 kıta, 2 şehir/ })).toBeVisible();

  const save = async (button: string) => {
    const [file] = await Promise.all([page.waitForEvent("download"), modal.getByRole("button", { name: button }).click()]);
    return { name: file.suggestedFilename(), data: readFileSync(await file.path()) };
  };
  const pdf = await save("PDF indir");
  expect(pdf.name).toBe("trip-pin-dunya-posteri-a4.pdf");
  expect(pdf.data.subarray(0, 5).toString()).toBe("%PDF-");
  await modal.getByLabel("Kâğıt boyutu").selectOption("A3");
  const png = await save("PNG indir");
  expect(png.name).toBe("trip-pin-dunya-posteri-a3.png");
  expect([png.data.readUInt32BE(16), png.data.readUInt32BE(20)]).toEqual([4800, 3394]);

  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
});

// Telefonda menü altta durur ve paneli kapatmaz; harita açılışta pinlere sığar; kapalı menüde açık süzgeç çip olarak görünür.
test("telefonda alt menü, açılışta pinlere sığan harita ve süzgeç çipi", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.addInitScript(() => {
    const base = { createdAt: new Date().toISOString() };
    localStorage.setItem(
      "tripPin.pins.v1",
      JSON.stringify([
        { ...base, id: "a", name: "Lima", status: "visited", category: "city", lat: -12.05, lng: -77.04, country: "Peru", countryCode: "PE" },
        { ...base, id: "b", name: "Machu Picchu", status: "wishlist", category: "landmark", lat: -13.16, lng: -72.55, country: "Peru", countryCode: "PE" },
      ]),
    );
  });
  await page.goto("./");

  const nav = (await page.locator("nav.tabs").boundingBox())!;
  const sheet = (await page.locator(".sidebar").boundingBox())!;
  expect(Math.round(nav.y + nav.height)).toBe(780);
  expect(sheet.y + sheet.height).toBeLessThanOrEqual(nav.y + 1);

  // Pinler panelin üstünde kalan harita alanında.
  const marker = page.locator(".map-wrap .pin-marker, .map-wrap .pin-cluster").first();
  // Yakınlık değişince işaretçi yeniden çizilir; o anda kutusu okunamayabilir, bu yüzden tek seferde yoklanır.
  await expect
    .poll(async () => {
      const b = await marker.boundingBox();
      return !!b && b.x > 0 && b.x < 390 && b.y > 50 && b.y + b.height < sheet.y;
    })
    .toBe(true);

  const tools = page.getByRole("button", { name: /Süz ve sırala/ });
  await tools.click();
  await page.locator(".category-filter .chip", { hasText: "Simge yapı" }).click();
  await tools.click();
  await expect(page.locator(".pin-row")).toHaveCount(1);
  await page.getByRole("button", { name: "Simge yapı süzgecini kaldır" }).click();
  await expect(page.locator(".pin-row")).toHaveCount(2);

  await page.locator("nav.tabs").getByRole("button", { name: /Seyahat/ }).click();
  await expect(page.locator('nav.tabs [aria-current="page"]')).toContainText("Seyahat");
});

// Hiç pini olmayan kullanıcı başlangıç önerisine dokunup ilk pinini ekler.
test("boş listede başlangıç önerisi", async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.goto("./");
  await page.locator(".starter .chip", { hasText: "İzmir" }).click();
  await page.locator(".pin-confirm").getByRole("button", { name: /Gittim/ }).click();
  await expect(page.locator(".pin-row", { hasText: "İzmir" })).toContainText("Türkiye");
  await expect(page.locator(".starter")).toHaveCount(0);
});

// Harita sunucusu ilk isteklere yanıt vermezse stil ve karo kendiliğinden yeniden istenir.
test.describe("harita sunucusu", () => {
  // Service worker'ın kendi istekleri page.route'a uğramaz; hatayı taklit edebilmek için kapalı.
  test.use({ serviceWorkers: "block" });

  test("harita yüklenemezse yeniden denenir", async ({ page }) => {
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
    const calls = { style: 0, source: 0, tile: 0 };
    const cors = { "access-control-allow-origin": "*" };
    await page.route("https://tiles.openfreemap.org/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.startsWith("/styles/")) {
        if (++calls.style === 1) return route.abort();
        return route.fulfill({
          headers: cors,
          json: {
            version: 8,
            sources: {
              base: { type: "vector", url: "https://tiles.openfreemap.org/base.json" },
              relief: { type: "raster", tiles: ["https://tiles.openfreemap.org/r/{z}/{x}/{y}.png"] },
            },
            layers: [{ id: "water", type: "fill", source: "base", "source-layer": "water" }],
          },
        });
      }
      if (path === "/base.json") {
        if (++calls.source === 1) return route.abort();
        return route.fulfill({ headers: cors, json: { tilejson: "3.0.0", tiles: ["https://tiles.openfreemap.org/t/{z}/{x}/{y}.pbf"], minzoom: 0, maxzoom: 0 } });
      }
      if (++calls.tile === 1) return route.abort();
      return route.fulfill({ headers: cors, contentType: "application/x-protobuf", body: "" });
    });
    await page.goto("./");
    const note = page.locator(".map-retry");
    await expect(note).toBeVisible();
    // Stil 2 sn, kaynak 4 sn, karo 2 sn sonra yeniden istenir.
    await expect(note).toHaveCount(0, { timeout: 15_000 });
    await expect.poll(() => calls.tile, { timeout: 10_000 }).toBeGreaterThan(1);
    expect(calls).toMatchObject({ style: 3, source: 2 });
  });
});
