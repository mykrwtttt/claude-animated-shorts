// contact sheet: node sheet.cjs out.png cols img1 img2 ...
const { createCanvas, loadImage } = require('/home/user/claude-animated-shorts/video/node_modules/@napi-rs/canvas');
(async () => {
  const [out, colsS, ...files] = process.argv.slice(2);
  const cols = parseInt(colsS, 10);
  const imgs = await Promise.all(files.map((f) => loadImage(f)));
  const cw = 360, ch = Math.round((imgs[0].height / imgs[0].width) * cw);
  const rows = Math.ceil(imgs.length / cols);
  const cv = createCanvas(cols * cw, rows * ch);
  const g = cv.getContext('2d');
  g.fillStyle = '#222'; g.fillRect(0, 0, cv.width, cv.height);
  imgs.forEach((im, i) => { g.drawImage(im, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch); g.strokeStyle = '#ff0'; g.lineWidth = 2; g.strokeRect((i % cols) * cw, Math.floor(i / cols) * ch, cw, ch); });
  require('fs').writeFileSync(out, cv.toBuffer('image/png'));
  console.log('sheet', out, cv.width, cv.height);
})();
