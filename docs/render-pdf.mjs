import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(new URL("architecture.html", import.meta.url).href);
await page.pdf({ path: fileURLToPath(new URL("OutreachOS-architecture.pdf", import.meta.url)), preferCSSPageSize: true, printBackground: true });
await browser.close();
