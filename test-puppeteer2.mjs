import puppeteer from 'puppeteer';

(async () => {
  const browser = await puppeteer.launch();
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:3002/test3', { waitUntil: 'networkidle0' });
  
  await page.click('#btn');
  // wait for Vue reactivity
  await new Promise(r => setTimeout(r, 100));
  
  const html = await page.evaluate(() => document.body.innerHTML);
  console.log(html);
  
  await browser.close();
})();
