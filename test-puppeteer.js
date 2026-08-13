import puppeteer from 'puppeteer';

(async () => {
  const browser = await puppeteer.launch();
  const page = await browser.newPage();
  
  // Go to the local dev server
  await page.goto('http://127.0.0.1:3002/components/composite-input', { waitUntil: 'networkidle0' });

  // Wait for the cascading input showcase
  // Get all showcase viewer titles
  await page.waitForSelector('.showcase-viewer');
  
  // Find the Country Combobox. 
  // It's the 3rd showcase
  const html = await page.evaluate(() => {
    return document.body.innerHTML;
  });
  
  console.log(html.substring(0, 100)); // Just check if it loaded
  await browser.close();
})();
