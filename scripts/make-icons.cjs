// Renders the app icons from the in-game 3D character. Needs Playwright with Chromium
// installed and the dev server running:
//   npx vite --port 5173 &  node scripts/make-icons.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const outDir = path.join(__dirname, '..', 'public', 'icons');
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:5173/');
  const icons = await page.evaluate(async () => {
    const { makePortraits } = await import('/src/scene/portraits.js');
    const { ROSTER } = await import('/src/scene/characters.js');
    const shot = makePortraits([ROSTER[0]], 512).chompy;
    const img = new Image();
    img.src = shot;
    await img.decode();
    const draw = (size, pad, round) => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#5fc4a6');
      grad.addColorStop(1, '#1f6f63');
      g.fillStyle = grad;
      if (round) {
        g.beginPath();
        g.roundRect(0, 0, size, size, size * 0.22);
        g.fill();
      } else g.fillRect(0, 0, size, size);
      // Sunny disc behind the head.
      g.fillStyle = '#ffd36b';
      g.beginPath();
      g.arc(size * 0.5, size * 0.48, size * (0.36 - pad * 0.5), 0, Math.PI * 2);
      g.fill();
      const s = size * (1 - pad * 2) * 1.05;
      g.drawImage(img, (size - s) / 2 + size * 0.07, (size - s) / 2 + size * 0.1, s, s);
      // Pickleball in the corner.
      const r = size * 0.11;
      const bx = size * (0.78 - pad * 0.4);
      const by = size * (0.78 - pad * 0.4);
      g.fillStyle = '#e9ff4a';
      g.strokeStyle = '#1d2a1f';
      g.lineWidth = size * 0.018;
      g.beginPath();
      g.arc(bx, by, r, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#b8cc24';
      for (const [dx, dy] of [[-0.35, -0.3], [0.3, -0.15], [-0.05, 0.35]]) {
        g.beginPath();
        g.arc(bx + dx * r, by + dy * r, r * 0.16, 0, Math.PI * 2);
        g.fill();
      }
      return c.toDataURL('image/png');
    };
    return {
      'icon-512.png': draw(512, 0, false),
      'icon-192.png': draw(192, 0, false),
      'maskable-512.png': draw(512, 0.1, false),
      'apple-touch-icon.png': draw(180, 0, false),
    };
  });
  for (const [name, url] of Object.entries(icons)) {
    fs.writeFileSync(path.join(outDir, name), Buffer.from(url.split(',')[1], 'base64'));
  }
  await browser.close();
  console.log('icons written to', outDir);
})();
