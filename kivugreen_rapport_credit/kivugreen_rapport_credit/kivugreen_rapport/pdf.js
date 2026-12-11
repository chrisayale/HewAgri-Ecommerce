// Conversion HTML -> PDF A4 avec Chromium (Playwright).
// Usage : node pdf.js config.json   (config : {html, pdf, entete, pied})
const fs = require('fs');
const { pathToFileURL } = require('url');

function chargerPlaywright() {
  try { return require('playwright'); } catch (e) {}
  // installation globale (ex. /usr/lib/node_modules ou NODE_PATH)
  const { execSync } = require('child_process');
  try {
    const racine = execSync('npm root -g').toString().trim();
    return require(require('path').join(racine, 'playwright'));
  } catch (e) {
    console.error("Le paquet Node 'playwright' est introuvable : npm i playwright && npx playwright install chromium");
    process.exit(2);
  }
}

(async () => {
  const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const { chromium } = chargerPlaywright();
  const opts = {};
  if (process.env.CHROMIUM_PATH) opts.executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(opts);
  try {
    const page = await browser.newPage();
    // pathToFileURL gère les chemins Windows (C:\...) comme Linux
    await page.goto(pathToFileURL(cfg.html).href, { waitUntil: 'load' });
    await page.pdf({
      path: cfg.pdf,
      format: 'A4',
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: cfg.entete,
      footerTemplate: cfg.pied,
      margin: { top: '23mm', bottom: '22mm', left: '0', right: '0' },
    });
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
