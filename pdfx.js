// Ergänzt Farbprofil und Metadaten für PDF/X-4
function assertCmyk(buffer, file) {
  const data = new Uint8Array(buffer);
  for (let i = 2; i < data.length - 9; i += 2 + data[i + 2] * 256 + data[i + 3]) {
    if ([0xc0, 0xc1, 0xc2].includes(data[i + 1])) {
      if (data[i + 9] === 4) return;
      break;
    }
  }
  throw new Error(`${file} ist kein CMYK-JPEG`);
}

async function addPdfX(doc, icc) {
  const { PDFName, PDFString, PDFHexString } = PDFLib;
  const { context, catalog } = doc;
  const title = 'Flyer Heilpädagogische Praxis Weyland';
  const tool = 'Flyer-Generator Weyland';
  const now = new Date(Math.floor(Date.now() / 1000) * 1000);
  const date = now.toISOString().replace('.000Z', 'Z');
  const id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

  doc.setTitle(title);
  doc.setCreator(tool);
  doc.setProducer(tool);
  doc.setCreationDate(now);
  doc.setModificationDate(now);
  doc.getInfoDict().set(PDFName.of('Trapped'), PDFName.of('False'));

  const profile = context.register(context.flateStream(new Uint8Array(icc), { N: 4 }));
  catalog.set(PDFName.of('OutputIntents'), context.obj([{
    Type: 'OutputIntent',
    S: 'GTS_PDFX',
    OutputConditionIdentifier: PDFString.of('FOGRA39'),
    RegistryName: PDFString.of('http://www.color.org'),
    Info: PDFString.of('ISO Coated v2 300% (ECI)'),
    DestOutputProfile: profile,
  }]));

  const xmp = `<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/"
 xmlns:pdf="http://ns.adobe.com/pdf/1.3/" xmlns:xmpMM="http://ns.adobe.com/xap/1.0/mm/" xmlns:pdfxid="http://www.npes.org/pdfx/ns/id/">
<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${title}</rdf:li></rdf:Alt></dc:title>
<xmp:CreatorTool>${tool}</xmp:CreatorTool><xmp:CreateDate>${date}</xmp:CreateDate>
<xmp:ModifyDate>${date}</xmp:ModifyDate><xmp:MetadataDate>${date}</xmp:MetadataDate>
<pdf:Producer>${tool}</pdf:Producer><pdf:Trapped>False</pdf:Trapped>
<xmpMM:DocumentID>uuid:${id}</xmpMM:DocumentID><xmpMM:InstanceID>uuid:${id}</xmpMM:InstanceID>
<xmpMM:VersionID>1</xmpMM:VersionID><xmpMM:RenditionClass>default</xmpMM:RenditionClass>
<pdfxid:GTS_PDFXVersion>PDF/X-4</pdfxid:GTS_PDFXVersion>
</rdf:Description></rdf:RDF></x:xmpmeta>
<?xpacket end="w"?>`;
  const metadata = context.stream(new TextEncoder().encode(xmp), { Type: 'Metadata', Subtype: 'XML' });
  catalog.set(PDFName.of('Metadata'), context.register(metadata));
  context.trailerInfo.ID = context.obj([PDFHexString.of(id), PDFHexString.of(id)]);
}
