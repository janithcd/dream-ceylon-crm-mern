const mongoose = require("mongoose");
const Admin = require("../models/Admin");

async function main() {
    // Never create accounts in a remote or production database.
    if (process.env.CI_SMOKE_TESTS !== "true" ||
        process.env.MONGO_URI !== "mongodb://mongo:27017/dream-ceylon-crm-dev") {
        throw new Error("Browser fixtures require the disposable Docker Compose CI database");
    }
    const email = process.env.CRM_E2E_EMAIL;
    const password = process.env.CRM_E2E_PASSWORD;
    if (!/^ci-browser-[0-9]+-[0-9]+@example\.invalid$/.test(email || "") ||
        !/^[a-f0-9]{48}$/.test(password || "")) {
        throw new Error("Expected random, CI-only browser fixture credentials");
    }
    await mongoose.connect(process.env.MONGO_URI);
    try {
        await Admin.create({ name: "CI Browser Viewer", email, password, role: "Viewer" });
        console.log("Disposable browser viewer created");
    } finally {
        await mongoose.disconnect();
    }
}

main().catch((error) => {
    console.error("Browser fixture initialization failed:", error.name);
    process.exitCode = 1;
});
