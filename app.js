const MM = 72 / 25.4;
const PAGE = { width: 858.898, height: 612.283, bleed: 3 * MM };  // A4 quer + 3 mm Beschnitt
const PANEL_WIDTHS = [[97, 100, 100], [100, 100, 97]];            // Wickelfalz: außen, innen (mm)
const BANDS = [[[0, 26], [584.4, PAGE.height]], [[584.4, PAGE.height]]];
const PANEL_NAMES = PANELS.map((panel) => panel.name);
const MARGIN = { left: 6 * MM, right: 4 * MM };  // Abstand zum Falz bzw. Schnitt
const LAST_LINE = 528;                          // tiefste Grundlinie über dem Fußlogo
const STYLES = {
  h:       { font: 'b',  size: 13, leading: 15.6 },
  sub:     { font: 'b',  size: 11, leading: 13.4 },
  text:    { font: 'r',  size: 11, leading: 13.4 },
  title:   { font: 'bi', size: 13, leading: 19.5, center: true },
  caption: { font: 'b',  size: 11, leading: 13.4, center: true },
};
const PARAGRAPH_GAP = 8;
const FONTS = {
  r:  { file: 'montserrat-regular.ttf',    family: 'FlyerRegular' },
  b:  { file: 'montserrat-bold.ttf',       family: 'FlyerBold' },
  bi: { file: 'montserrat-bolditalic.ttf', family: 'FlyerBoldItalic' },
};
// Beide Grüntöne stammen direkt aus dem Logo
const TEXT_GREEN = LOGO[2];  // dunkles Gras: Schrift
const BAND_GREEN = LOGO[0];  // helles Grün: Balken
const STORAGE_KEY = 'flyer-weyland-v2';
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
const textOf = (block) => state.text[block.id] ?? block.text;

// Linker Rand und Breite eines Feldes an seiner aktuellen Position
function placement(panel) {
  const side = sideOf(panel);
  const index = state.order[side].indexOf(panel);
  const widths = PANEL_WIDTHS[side];
  const left = PAGE.bleed + widths.slice(0, index).reduce((sum, w) => sum + w, 0) * MM;
  return { left, width: widths[index] * MM };
}

const imageX = ({ panel, w }) => placement(panel).left + (placement(panel).width - w) / 2;

// Bricht eine Zeile am Wortende um; Einrückungen bleiben erhalten
function wrap(line, maxWidth) {
  const indent = line.match(/^ */)[0];
  const result = [];
  let current = null;
  for (const word of line.slice(indent.length).split(' ')) {
    const next = current === null ? indent + word : `${current} ${word}`;
    if (current !== null && measure.measureText(next).width > maxWidth) {
      result.push(current);
      current = indent + word;
    } else current = next;
  }
  result.push(current);
  return result;
}

// Ergibt alle Textzeilen eines Feldes. Vorschau und PDF nutzen dieselbe Berechnung.
function layout(panel) {
  const { left, width } = placement(panel);
  const maxWidth = width - MARGIN.left - MARGIN.right;
  const lines = [];
  let baseline = null;
  let previous = null;
  for (const block of PANELS[panel].blocks) {
    const { font, size, leading, center } = STYLES[block.type];
    measure.font = `${size}px ${FONTS[font].family}`;
    measure.fontKerning = 'none';
    if (block.y) baseline = block.y;
    else if (!previous) baseline = 54;
    else if (previous === 'h') baseline += baseline < 100 ? 36 : 22;  // erste Überschrift bzw. weitere
    else if (block.type === 'h') baseline += 34;
    else if (block.type === 'sub') baseline += 30;
    else if (previous === 'sub') baseline += 22;
    else baseline += leading + PARAGRAPH_GAP;

    let first = true;
    let gap = false;
    for (const raw of textOf(block).split('\n')) {
      if (!raw.trim()) { gap = !first; continue; }
      for (const text of wrap(raw, maxWidth)) {
        if (!first) baseline += leading + (gap ? PARAGRAPH_GAP : 0);
        const textWidth = measure.measureText(text).width;
        const x = center ? left + (width - textWidth) / 2 : left + MARGIN.left;
        lines.push({ id: block.id, text, x, y: baseline, size, font, tooWide: textWidth > maxWidth });
        first = false;
        gap = false;
      }
    }
    previous = block.type;
  }
  return lines;
}

function svg(parent, tag, attributes) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  parent.append(element);
  return element;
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
    svg(page, 'rect', { x: 0, y: top, width: PAGE.width, height: bottom - top, fill: BAND_GREEN.rgb });
  }
  for (const image of IMAGES.filter(({ panel }) => sideOf(panel) === side)) {
    const { file, y, w, h } = image;
    if (file === 'logo') {
      const group = svg(page, 'g', { transform: `translate(${imageX(image)} ${y}) scale(${w / 100})` });
      for (const { d, rgb } of LOGO) svg(group, 'path', { d, fill: rgb });
    } else {
      svg(page, 'image', { href: file, x: imageX(image), y, width: w, height: h, preserveAspectRatio: 'none' });
    }
  }
  for (const panel of state.order[side]) {
    for (const { id, text, x, y, size, font } of layout(panel)) {
      const element = svg(page, 'text', { x, y, 'font-size': size, 'font-family': FONTS[font].family, fill: TEXT_GREEN.rgb });
      element.textContent = text;
      element.onclick = () => focusField(id);
    }
  }
  let foldX = PAGE.bleed;
  for (const width of PANEL_WIDTHS[side].slice(0, 2)) {
    foldX += width * MM;
    svg(page, 'line', { x1: foldX, x2: foldX, y1: 0, y2: PAGE.height, class: 'fold guide' });
  }
  svg(page, 'rect', { x: PAGE.bleed, y: PAGE.bleed, width: PAGE.width - 2 * PAGE.bleed,
    height: PAGE.height - 2 * PAGE.bleed, class: 'trim guide' });
}

function focusField(id) {
  const field = document.getElementById(id);
  field.closest('details').open = true;
  field.focus();
  field.scrollIntoView({ block: 'center' });
}

function buildEditor() {
  const editor = $('#editor');
  editor.textContent = '';
  for (const panel of PANELS) {
    const group = add(editor, 'details', '');
    add(group, 'summary', '').textContent = panel.name;
    for (const block of panel.blocks) {
      const field = add(group, 'textarea', block.type);
      field.id = block.id;
      field.value = textOf(block);
      field.rows = field.value.split('\n').length + 1;
      field.oninput = () => {
        state.text[block.id] = field.value;
        save();
        pages.forEach(renderPage);
        checkOverflow();
      };
    }
  }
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
  const problems = PANELS.flatMap((panel, index) => layout(index).filter((line) => {
    const onImage = IMAGES.some((image) => image.panel === index
      && line.y > image.y && line.y - line.size < image.y + image.h);
    return line.tooWide || onImage || (line.y > LAST_LINE && sideOf(index) === 1);
  }).map(() => panel.name));
  warning.textContent = problems.length ? `Achtung, Text passt nicht: Feld „${problems[0]}“` : '';
}

function render() {
  pages.forEach(renderPage);
  renderOrderControls();
  checkOverflow();
}

async function loadBytes(file) {
  const response = await fetch(file);
  if (!response.ok) throw new Error(`${file} fehlt`);
  return response.arrayBuffer();
}

async function createPdf() {
  const { PDFDocument, cmyk } = PDFLib;
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.registerFontkit(fontkit);
  const textColor = cmyk(...TEXT_GREEN.cmyk);
  const bandColor = cmyk(...BAND_GREEN.cmyk);
  const { width, height, bleed } = PAGE;

  const fonts = {};
  for (const [key, { file }] of Object.entries(FONTS)) {
    fonts[key] = await doc.embedFont(await loadBytes(file), { features: { liga: false, kern: false } });
  }
  const images = {};
  for (const { file } of IMAGES.filter((image) => image.file !== 'logo')) {
    const cmykFile = file.replace('.jpg', '_cmyk.jpg');
    const bytes = await loadBytes(cmykFile);
    assertCmyk(bytes, cmykFile);
    images[file] = await doc.embedJpg(bytes);
  }
  const bleedMm = Number($('#printer').value);
  const crop = bleed - bleedMm * MM;  // Flyeralarm: nur 1 mm Beschnitt
  for (const side of [0, 1]) {
    const page = doc.addPage([width, height]);
    for (const box of ['setMediaBox', 'setCropBox', 'setBleedBox']) {
      page[box](crop, crop, width - 2 * crop, height - 2 * crop);
    }
    page.setTrimBox(bleed, bleed, width - 2 * bleed, height - 2 * bleed);
    for (const [top, bottom] of BANDS[side]) {
      page.drawRectangle({ x: 0, y: height - bottom, width, height: bottom - top, color: bandColor });
    }
    for (const image of IMAGES.filter(({ panel }) => sideOf(panel) === side)) {
      const { file, y, w, h } = image;
      if (file === 'logo') {
        for (const layer of LOGO) {
          page.drawSvgPath(layer.d, { x: imageX(image), y: height - y, scale: w / 100, color: cmyk(...layer.cmyk) });
        }
      } else {
        page.drawImage(images[file], { x: imageX(image), y: height - y - h, width: w, height: h });
      }
    }
    for (const panel of state.order[side]) {
      for (const { text, x, y, size, font } of layout(panel)) {
        page.drawText(text, { x, y: height - y, size, font: fonts[font], color: textColor });
      }
    }
  }
  await addPdfX(doc, await loadBytes('ISOcoated_v2_300_eci.icc'));
  const bytes = await doc.save();
  bytes[7] = '6'.charCodeAt(0);  // PDF/X-4 basiert auf PDF 1.6
  return bytes;
}

$('#download').onclick = async () => {
  try {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([await createPdf()], { type: 'application/pdf' }));
    const size = $('#printer').value === '1' ? '299x212' : '303x216';
    link.download = `Flyer_Weyland_Wickelfalz_${size}mm_PDFX4.pdf`;
    link.click();
  } catch (error) {
    warning.textContent = `PDF-Fehler: ${error.message}`;
  }
};
$('#guides').onchange = (event) => $('main').classList.toggle('hide-guides', !event.target.checked);

let resetArmed = false;
$('#reset').onclick = ({ target }) => {
  if (resetArmed) { state = defaults(); save(); buildEditor(); render(); }
  resetArmed = !resetArmed;
  target.textContent = resetArmed ? 'Wirklich? Nochmal klicken' : 'Alles zurücksetzen';
};

Promise.all(Object.values(FONTS).map(({ family, file }) => {
  const face = new FontFace(family, `url(${file})`);
  document.fonts.add(face);
  return face.load();
})).then(() => { buildEditor(); render(); });
