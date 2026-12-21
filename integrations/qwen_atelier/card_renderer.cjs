'use strict';
// Run only the local Atelier artwork modules. No studio session or gallery paths in the browser.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const asset = (web, name) => fs.readFileSync(path.join(web, name + '.js'), 'utf8');

function options(web) {
  const scope = vm.createContext({});
  for (const name of ['card-design', 'card-art']) {
    vm.runInContext(asset(web, name), scope, {filename: name + '.js', timeout: 3000});
  }
  return vm.runInContext('(' + function () {
    const names = table => Object.fromEntries(Object.entries(table).map(([id, obj]) => [id, obj.name]));
    return {
      presets: CardDesign.sets,
      frame: names(CardArt.frames), pattern: CardDesign.patterns,
      palette: {auto:'跟随卡框', ...names(CardDesign.palettes)}, effect: CardDesign.effects
    };
  }.toString() + ')()', scope);
}

async function launch() {
  const {chromium} = require('playwright');
  const candidates = [
    path.join(process.env.PROGRAMFILES || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'),
    chromium.executablePath()
  ];
  let failure;
  for (const executablePath of candidates.filter(file => fs.existsSync(file))) {
    try {
      return await chromium.launch({executablePath, headless:true, chromiumSandbox:true,
        args:['--disable-gpu','--disable-background-networking'], timeout:6500});
    } catch (err) {
      failure = err.message.split('\n')[0];
    }
  }
  throw new Error('制卡需要本机 Chrome、Edge 或 Playwright Chromium。' + (failure || '未找到浏览器'));
}

async function render(input) {
  const browser = await launch();
  try {
    const page = await browser.newPage({offline:true, serviceWorkers:'block'});
    page.setDefaultTimeout(8000);
    for (const name of ['card-viewer', 'card-design', 'card-art']) {
      await page.addScriptTag({content:asset(input.web, name)});
    }
    const data = fs.readFileSync(path.join(input.dir, 'source')).toString('base64');
    const result = await page.evaluate(async ({layout, data}) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + data;
      await img.decode();
      await document.fonts.ready;
      const face = CardArt.canvas(), back = CardArt.canvas(), preview = CardArt.canvas();
      CardArt.paint(face, layout, img);
      CardArt.paint(back, layout, null, true);
      preview.width *= 2;
      const c = preview.getContext('2d');
      c.drawImage(face, 0, 0);
      c.drawImage(back, face.width, 0);
      const png = canvas => canvas.toDataURL('image/png').split(',')[1];
      return {front:png(face), back:png(back), both:png(preview),
              html:await CardArt.offline(layout, face, back).text()};
    }, {layout:input.layout, data});
    for (const key of ['front', 'back', 'both', 'html']) {
      fs.writeFileSync(path.join(input.dir, key), result[key], {
        encoding:key === 'html' ? 'utf8' : 'base64', flag:'wx'
      });
    }
    return {rendered:true};
  } finally {
    await browser.close();
  }
}

async function main() {
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  if (input.action === 'options') return options(input.web);
  if (input.action === 'render') return render(input);
  throw new Error('未知制卡命令');
}
module.exports = {launch};
if (require.main === module) {
  main().then(value => process.stdout.write(JSON.stringify(value))).catch(err => {
    console.error(err.message.split('\n')[0]);
    process.exitCode = 1;
  });
}
