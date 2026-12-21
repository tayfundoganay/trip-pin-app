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
