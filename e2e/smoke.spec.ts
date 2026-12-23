import { expect, test } from "@playwright/test";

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
