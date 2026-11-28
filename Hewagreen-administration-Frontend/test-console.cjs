const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  const consoleMessages = [];
  const errors = [];
  
  page.on('console', msg => {
    consoleMessages.push({ type: msg.type(), text: msg.text() });
  });
  
  page.on('pageerror', error => {
    errors.push(error.message);
  });
  
  try {
    await page.goto('http://localhost:4003/creditbank/toutcredits', { 
      waitUntil: 'networkidle',
      timeout: 60000 
    });
    
    // Wait a bit for any hydration errors
    await page.waitForTimeout(3000);
    
    console.log('=== CONSOLE MESSAGES ===');
    consoleMessages.forEach(msg => {
      console.log(`[${msg.type}] ${msg.text}`);
    });
    
    console.log('\n=== PAGE ERRORS ===');
    errors.forEach(err => {
      console.log(err);
    });
    
    if (consoleMessages.length === 0 && errors.length === 0) {
      console.log('\n✓ No console warnings or errors detected!');
    }
    
  } catch (e) {
    console.log('Error:', e.message);
  }
  
  await browser.close();
})();
