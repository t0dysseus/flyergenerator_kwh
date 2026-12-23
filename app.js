const MM = 72 / 25.4;
const PAGE = { width: 858.898, height: 612.283, bleed: 3 * MM };  // A4 quer + 3 mm Beschnitt
const PANEL_WIDTHS = [[97, 100, 100], [100, 100, 97]];            // Wickelfalz: außen, innen (mm)
const BANDS = [[[0, 26], [584.4, PAGE.height]], [[584.4, PAGE.height]]];
const PANEL_NAMES = ['Kontakt', 'Themen', 'Titel', 'Für wen', 'Angebot', 'Über mich'];
const FONTS = {  // Kürzel: Datei, CSS-Name, Oberlänge, Unterlänge
  r:  { file: 'montserrat-regular.ttf',    family: 'FlyerRegular',    asc: .968, desc: .251 },
  b:  { file: 'montserrat-bold.ttf',       family: 'FlyerBold',       asc: .968, desc: .251 },
  bi: { file: 'montserrat-bolditalic.ttf', family: 'FlyerBoldItalic', asc: .968, desc: .251 },
  a:  { file: 'arimo-regular.ttf',         family: 'FlyerList',       asc: .905, desc: .212 },
};
const STORAGE_KEY = 'flyer-weyland-v1';
const defaults = () => ({ order: [[1, 0, 2], [3, 4, 5]], text: {} });

const $ = (selector) => document.querySelector(selector);
const pages = document.querySelectorAll('.page');
const warning = $('#warning');
const measure = document.createElement('canvas').getContext('2d');
let state = defaults();
try { Object.assign(state, JSON.parse(localStorage.getItem(STORAGE_KEY))); } catch {}

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { warning.textContent = 'Speichern im Browser nicht möglich.'; }
}

const sideOf = (panel) => (panel < 3 ? 0 : 1);
const textOf = ([id, , , , , , , original]) => state.text[id] ?? original;

// Linker Rand, Breite und Verschiebung eines Feldes an seiner aktuellen Position
function placement(panel) {
  const side = sideOf(panel);
  const index = state.order[side].indexOf(panel);
  const widths = PANEL_WIDTHS[side];
  const left = PAGE.bleed + widths.slice(0, index).reduce((sum, w) => sum + w, 0) * MM;
  const originalLeft = PAGE.bleed + 99 * MM * (panel % 3);
  const narrowNudge = widths[index] < 100 ? 1.5 * MM : 0;
  return { left, width: widths[index] * MM, shift: left - originalLeft - narrowNudge };
}

function add(parent, tag, className, style = {}) {
  const element = document.createElement(tag);
  element.className = className;
  Object.assign(element.style, style);
  parent.append(element);
  return element;
}

function renderPage(page, side) {
  page.textContent = '';
  for (const [top, bottom] of BANDS[side]) {
    add(page, 'div', 'band', { top: `${top}px`, height: `${bottom - top}px` });
  }
  for (const [panel, file, x, y, w, h] of IMAGES) {
    if (sideOf(panel) !== side) continue;
    add(page, 'img', '', {
      left: `${x + placement(panel).shift}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`,
    }).src = file;
  }
  for (const block of BLOCKS) {
    const [id, panel, x, baseline, size, leading, font] = block;
    if (sideOf(panel) !== side) continue;
    const { family, asc, desc } = FONTS[font];
    const element = add(page, 'div', 'text', {
      left: `${x + placement(panel).shift}px`,
      top: `${baseline - leading / 2 - (asc - desc) / 2 * size}px`,
      font: `${size}px/${leading}px ${family}`,
    });
    element.contentEditable = 'plaintext-only';
    element.textContent = textOf(block);
    element.oninput = () => {
      state.text[id] = element.innerText.replace(/\n$/, '');
      save();
      checkOverflow();
    };
  }
  let foldX = PAGE.bleed;
  for (const width of PANEL_WIDTHS[side].slice(0, 2)) {
    foldX += width * MM;
    add(page, 'div', 'fold guide', { left: `${foldX}px` });
  }
  add(page, 'div', 'trim guide');
}

function renderOrderControls() {
  const container = $('#order');
  container.textContent = '';
  state.order.forEach((order, side) => order.forEach((panel, position) => {
    const select = add(container, 'select', '');
    const label = `${side ? 'Innen' : 'Außen'} ${position + 1}`;
    select.title = label;
    [0, 1, 2].map((i) => i + side * 3).forEach((id) => {
      select.add(new Option(`${label}: ${PANEL_NAMES[id]}`, id, false, id === panel));
    });
    select.onchange = () => {  // gewähltes Feld mit dem bisherigen tauschen
      const chosen = Number(select.value);
      const other = order.indexOf(chosen);
      [order[position], order[other]] = [chosen, order[position]];
      save();
      render();
    };
  }));
}

function checkOverflow() {
  let problem = '';
  for (const block of BLOCKS) {
    const [, panel, x, baseline, size, leading, font] = block;
    const { left, width, shift } = placement(panel);
    const lowest = sideOf(panel) || baseline > 500 ? 584 : 590;
    measure.font = `${size}px ${FONTS[font].family}`;
    textOf(block).split('\n').forEach((line, i) => {
      const tooWide = x + shift + measure.measureText(line).width > left + width - 2 * MM;
      if (line && (tooWide || baseline + i * leading > lowest)) problem ||= line;
    });
  }
  warning.textContent = problem ? `Achtung, ragt über das Feld hinaus: „${problem.slice(0, 40)}“` : '';
}

function render() {
  pages.forEach(renderPage);
  renderOrderControls();
  document.fonts.ready.then(checkOverflow);
}

async function loadBytes(file) {
  const response = await fetch(file);
  if (!response.ok) throw new Error(`${file} fehlt`);
  return response.arrayBuffer();
}

async function createPdf() {
  const { PDFDocument, cmyk } = PDFLib;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const color = cmyk(.72, 0, .51, 0);
  const { width, height, bleed } = PAGE;

  const fonts = {};
  for (const [key, { file }] of Object.entries(FONTS)) {
    fonts[key] = await doc.embedFont(await loadBytes(file), { features: { liga: false, kern: false } });
  }
  const images = {};
  for (const file of new Set(IMAGES.map((image) => image[1]))) {
    const bytes = await loadBytes(file);
    images[file] = file.endsWith('.png') ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  }

  for (const side of [0, 1]) {
    const page = doc.addPage([width, height]);
    page.setBleedBox(0, 0, width, height);
    page.setTrimBox(bleed, bleed, width - 2 * bleed, height - 2 * bleed);
    for (const [top, bottom] of BANDS[side]) {
      page.drawRectangle({ x: 0, y: height - bottom, width, height: bottom - top, color });
    }
    for (const [panel, file, x, y, w, h] of IMAGES) {
      if (sideOf(panel) !== side) continue;
      page.drawImage(images[file], { x: x + placement(panel).shift, y: height - y - h, width: w, height: h });
    }
    for (const block of BLOCKS) {
      const [, panel, x, baseline, size, leading, font] = block;
      if (sideOf(panel) !== side) continue;
      textOf(block).replace(/\r/g, '').replace(/\u00a0/g, ' ').split('\n').forEach((line, i) => {
        if (!line) return;
        page.drawText(line, {
          x: x + placement(panel).shift, y: height - baseline - i * leading,
          size, font: fonts[font], color,
        });
      });
    }
  }
  return doc.save();
}

$('#download').onclick = async () => {
  try {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([await createPdf()], { type: 'application/pdf' }));
    link.download = 'Flyer_Weyland_Wickelfalz_303x216mm.pdf';
    link.click();
  } catch (error) {
    warning.textContent = `PDF-Fehler: ${error.message}`;
  }
};
$('#guides').onchange = (event) => $('main').classList.toggle('hide-guides', !event.target.checked);

let resetArmed = false;
$('#reset').onclick = ({ target }) => {
  if (resetArmed) { state = defaults(); save(); render(); }
  resetArmed = !resetArmed;
  target.textContent = resetArmed ? 'Wirklich? Nochmal klicken' : 'Alles zurücksetzen';
};

for (const { family, file } of Object.values(FONTS)) {
  const face = new FontFace(family, `url(${file})`);
  document.fonts.add(face);
  face.load();
}
render();
