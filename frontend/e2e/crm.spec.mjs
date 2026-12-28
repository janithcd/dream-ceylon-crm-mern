import { expect, test } from "@playwright/test";

test("protected deep links redirect to the login page without a white screen", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/bookings");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Dream Ceylon CRM" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Login", exact: true })).toBeVisible();
    expect(errors).toEqual([]);
});

test("real login, permission enforcement and logout on the disposable stack", async ({ page }) => {
    const email = process.env.CRM_E2E_EMAIL;
    const password = process.env.CRM_E2E_PASSWORD;
    if (!email || !password) throw new Error("Missing disposable CI browser credentials");

    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/login");
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill("incorrect-ci-password");
    await page.getByRole("button", { name: "Login", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("Invalid email or password");

    await page.locator('input[name="password"]').fill(password);
    await page.getByRole("button", { name: "Login", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();

    await page.goto("/admins");
    await expect(page).toHaveURL(/\/access-denied$/);
    await expect(page.getByRole("heading", { name: "Access Denied" })).toBeVisible();
    // Verify the API itself denies the Viewer, not merely the UI.
    const status = await page.evaluate(async () => {
        const admin = JSON.parse(localStorage.getItem("adminInfo"));
        const response = await fetch("/api/admins", {
            headers: { Authorization: `Bearer ${admin.token}` },
        });
        return response.status;
    });
    expect(status).toBe(403);
    await page.getByRole("button", { name: "Logout", exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/bookings");
    await expect(page).toHaveURL(/\/login$/);
    expect(errors).toEqual([]);
});
