// Minimal .xlsx writer: styled cells, merged ranges, one picture and native charts.
import { strToU8, zipSync } from "fflate";

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG_REL = "http://schemas.openxmlformats.org/package/2006/relationships";
const EMU_PER_PIXEL = 9525;

export const xmlEscape = (value) => String(value ?? "")
  // Control characters make Excel refuse the whole file.
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
  // With the u flag this only matches halves of a broken emoji.
  .replace(/[\uD800-\uDFFF]/gu, "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const columnName = (index) => {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
};
const cellRef = (row, column) => columnName(column) + (row + 1);

// Excel stores a date as local days since 1899-12-30, without a time zone.
export const toExcelDate = (date) =>
  (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds()) -
    Date.UTC(1899, 11, 30)) / 86400000;

const fontXml = ({ size = 10, color = "26304D", bold = false } = {}, tag = "font") =>
  `<${tag}>${bold ? "<b/>" : ""}<sz val="${size}"/><color rgb="FF${color}"/><${tag === "font" ? "name" : "rFont"} val="Segoe UI"/><family val="2"/></${tag}>`;

const createStyles = () => {
  const list = (first = []) => {
    const items = [...first];
    return { items, add: (xml) => { const at = items.indexOf(xml); return at >= 0 ? at : items.push(xml) - 1; } };
  };
  const fonts = list([fontXml()]);
  const fills = list(['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']);
  const borders = list(["<border><left/><right/><top/><bottom/><diagonal/></border>"]);
  const formats = list();
  const cells = list(['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']);
  const known = new Map();
  const add = (style) => {
    if (!style) return 0;
    const key = JSON.stringify(style);
    if (known.has(key)) return known.get(key);
    const { font, fill, border = {}, format, align = "left", wrap = false, indent = 0, shrink = false } = style;
    const side = (name) => (border[name] ? `<${name} style="${border[name][0]}"><color rgb="FF${border[name][1]}"/></${name}>` : `<${name}/>`);
    const index = cells.add(
      `<xf numFmtId="${format ? 164 + formats.add(format) : 0}" fontId="${fonts.add(fontXml(font))}" fillId="${fill ? fills.add(`<fill><patternFill patternType="solid"><fgColor rgb="FF${fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0}" borderId="${borders.add(`<border>${["left", "right", "top", "bottom"].map(side).join("")}<diagonal/></border>`)}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${align}" vertical="center"${indent ? ` indent="${indent}"` : ""}${wrap ? ' wrapText="1"' : ""}${shrink ? ' shrinkToFit="1"' : ""}/></xf>`);
    known.set(key, index);
    return index;
  };
  const block = (tag, { items }) => `<${tag} count="${items.length}">${items.join("")}</${tag}>`;
  const toXml = () => `${XML}<styleSheet xmlns="${MAIN}">${formats.items.length
    ? `<numFmts count="${formats.items.length}">${formats.items.map((code, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xmlEscape(code)}"/>`).join("")}</numFmts>` : ""}${
    block("fonts", fonts)}${block("fills", fills)}${block("borders", borders)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${
    block("cellXfs", cells)}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return { add, toXml };
};

export const createSheet = (name, { widths, tabColor, frozenRows = 0, printTitleRow = null } = {}) => {
  const rows = new Map();
  const rowAt = (row) => { if (!rows.has(row)) rows.set(row, { cells: new Map() }); return rows.get(row); };
  const sheet = {
    name, widths, tabColor, frozenRows, printTitleRow, rows, merges: [], charts: [], picture: null, filter: null,
    set: (row, column, value, style) => rowAt(row).cells.set(column, { value, style }),
    height: (row, points) => { rowAt(row).height = points; },
    // Merged cells keep the style in every cell so fills and borders are complete.
    span: (row, from, to, value, style) => {
      for (let column = from; column <= to; column += 1) sheet.set(row, column, column === from ? value : "", style);
      if (to > from) sheet.merges.push(cellRef(row, from) + ":" + cellRef(row, to));
    },
  };
  return sheet;
};

const cellXml = (row, column, { value, style }, styles) => {
  const open = `<c r="${cellRef(row, column)}" s="${styles.add(style)}"`;
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? `${open}><v>${toExcelDate(value)}</v></c>` : `${open}/>`;
  if (typeof value === "number") return Number.isFinite(value) ? `${open}><v>${value}</v></c>` : `${open}/>`;
  if (value === "" || value === null || value === undefined) return `${open}/>`;
  // Text is always written as text, so a name starting with "=" can never run as a formula.
  const text = Array.isArray(value)
    ? value.map((run) => `<r>${fontXml(run.font, "rPr")}<t xml:space="preserve">${xmlEscape(run.text)}</t></r>`).join("")
    : `<t xml:space="preserve">${xmlEscape(String(value).slice(0, 32000))}</t>`;
  return `${open} t="inlineStr"><is>${text}</is></c>`;
};

const sheetXml = (sheet, styles, hasDrawing, selected) => {
  const rowEntries = [...sheet.rows.entries()].sort((a, b) => a[0] - b[0]);
  const body = rowEntries.map(([row, { cells, height }]) =>
    `<row r="${row + 1}"${height ? ` ht="${height}" customHeight="1"` : ""}>${[...cells.entries()].sort((a, b) => a[0] - b[0])
      .map(([column, cell]) => cellXml(row, column, cell, styles)).join("")}</row>`).join("");
  const lastRow = rowEntries.length ? rowEntries.at(-1)[0] : 0;
  const all = `A1:${cellRef(lastRow, sheet.widths.length - 1)}`;
  const pane = sheet.frozenRows
    ? `<pane ySplit="${sheet.frozenRows}" topLeftCell="A${sheet.frozenRows + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${sheet.frozenRows + 1}" sqref="A${sheet.frozenRows + 1}"/>`
    : "";
  return `${XML}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetPr>${sheet.tabColor ? `<tabColor rgb="FF${sheet.tabColor}"/>` : ""}<pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="${all}"/><sheetViews><sheetView showGridLines="0"${selected ? ' tabSelected="1"' : ""} workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18" customHeight="1"/><cols>${
    sheet.widths.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join("")}</cols><sheetData>${body}</sheetData>${
    sheet.filter ? `<autoFilter ref="${sheet.filter}"/>` : ""}${
    sheet.merges.length ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map((ref) => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells>` : ""
  }<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;L&amp;8JJXCAPITAL&amp;R&amp;8Página &amp;P de &amp;N</oddFooter></headerFooter><ignoredErrors><ignoredError sqref="${all}" numberStoredAsText="1"/></ignoredErrors>${
    hasDrawing ? '<drawing r:id="rId1"/>' : ""}</worksheet>`;
};

const emu = (pixels) => Math.round(pixels * EMU_PER_PIXEL);
const cornerXml = (tag, column, x, row) => `<xdr:${tag}><xdr:col>${column}</xdr:col><xdr:colOff>${emu(x)}</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:${tag}>`;
const pictureAnchor = ({ column, x, row, width, height }, content) =>
  `<xdr:oneCellAnchor>${cornerXml("from", column, x, row)}<xdr:ext cx="${emu(width)}" cy="${emu(height)}"/>${content}<xdr:clientData/></xdr:oneCellAnchor>`;
// Charts hang from cells on both corners, so they line up with the table whatever the font.
const chartAnchor = ({ fromColumn, toColumn, toX = 0, row, rows }, content) =>
  `<xdr:twoCellAnchor>${cornerXml("from", fromColumn, 0, row)}${cornerXml("to", toColumn, toX, row + rows)}${content}<xdr:clientData/></xdr:twoCellAnchor>`;

const solid = (color, alpha) => `<a:solidFill><a:srgbClr val="${color}">${alpha ? `<a:alpha val="${alpha}"/>` : ""}</a:srgbClr></a:solidFill>`;
const chartText = (color, size, bold = false) =>
  `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${size}" b="${bold ? 1 : 0}">${solid(color)}<a:latin typeface="Segoe UI"/></a:defRPr></a:pPr><a:endParaRPr lang="es-ES"/></a:p></c:txPr>`;

// kind "bar": one bar per value, losses in their own colour. kind "area": running total.
const chartXml = ({ kind, name, categories, values, categoryRef, valueRef, format, color, negativeColor, minimum = null }) => {
  const cache = (tag, items, code = "") => `<c:${tag}>${code}<c:ptCount val="${items.length}"/>${items.map((item, i) => `<c:pt idx="${i}"><c:v>${xmlEscape(item)}</c:v></c:pt>`).join("")}</c:${tag}>`;
  const data = `<c:cat><c:strRef><c:f>${xmlEscape(categoryRef)}</c:f>${cache("strCache", categories)}</c:strRef></c:cat><c:val><c:numRef><c:f>${xmlEscape(valueRef)}</c:f>${cache("numCache", values, `<c:formatCode>${xmlEscape(format)}</c:formatCode>`)}</c:numRef></c:val>`;
  const head = (index) => `<c:idx val="${index}"/><c:order val="${index}"/><c:tx><c:v>${xmlEscape(name)}</c:v></c:tx>`;
  const show = (visible) => `<c:showLegendKey val="0"/><c:showVal val="${visible ? 1 : 0}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/>`;
  const labelStyle = (position) => `<c:numFmt formatCode="${xmlEscape(format)}" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${chartText("26304D", 900, true)}<c:dLblPos val="${position}"/>${show(true)}`;
  const axes = '<c:axId val="111"/><c:axId val="222"/>';
  let plot;
  if (kind === "bar") {
    const losses = values.map((value, i) => (value < 0
      ? `<c:dPt><c:idx val="${i}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/><c:spPr>${solid(negativeColor)}</c:spPr></c:dPt>` : "")).join("");
    plot = `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/><c:ser>${head(0)}<c:spPr>${solid(color)}</c:spPr><c:invertIfNegative val="0"/>${losses}<c:dLbls>${values.length <= 10 ? labelStyle("outEnd") : show(false)}</c:dLbls>${data}</c:ser><c:gapWidth val="${values.length > 3 ? 90 : 400}"/>${axes}</c:barChart>`;
  } else {
    const last = values.length - 1;
    const marker = values.length <= 24
      ? `<c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr>${solid(color)}<a:ln>${solid("FFFFFF")}</a:ln></c:spPr></c:marker>`
      : '<c:marker><c:symbol val="none"/></c:marker>';
    plot = `<c:areaChart><c:grouping val="standard"/><c:varyColors val="0"/><c:ser>${head(0)}<c:spPr>${solid(color, 16000)}</c:spPr>${data}</c:ser>${axes}</c:areaChart><c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/><c:ser>${head(1)}<c:spPr><a:ln w="25400" cap="rnd">${solid(color)}<a:round/></a:ln></c:spPr>${marker}<c:dLbls><c:dLbl><c:idx val="${last}"/>${labelStyle("t")}</c:dLbl>${show(false)}</c:dLbls>${data}<c:smooth val="0"/></c:ser><c:marker val="1"/>${axes}</c:lineChart>`;
  }
  const grid = `<c:majorGridlines><c:spPr><a:ln w="6350">${solid("E3E9F7")}</a:ln></c:spPr></c:majorGridlines>`;
  return `${XML}<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}"><c:roundedCorners val="0"/><c:chart><c:autoTitleDeleted val="1"/><c:plotArea><c:layout/>${plot}<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:spPr><a:ln w="9525">${solid("A9B4CF")}</a:ln></c:spPr>${chartText("4D5B7C", 900)}<c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="0"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="1"/></c:catAx><c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/>${minimum === null ? "" : `<c:min val="${minimum}"/>`}</c:scaling><c:delete val="0"/><c:axPos val="l"/>${grid}<c:numFmt formatCode="${xmlEscape(format)}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${chartText("4D5B7C", 900)}<c:crossAx val="111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx><c:spPr><a:noFill/></c:spPr></c:plotArea><c:plotVisOnly val="0"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr>${solid("FFFFFF")}<a:ln w="9525">${solid("DCE4F5")}</a:ln></c:spPr></c:chartSpace>`;
};

const relsXml = (items) => `${XML}<Relationships xmlns="${PKG_REL}">${items.map(([type, target], i) =>
  `<Relationship Id="rId${i + 1}" Type="${type.includes("/") ? type : `${REL}/${type}`}" Target="${target}"/>`).join("")}</Relationships>`;

/** Builds the workbook. The last hidden sheet, if given, only feeds the charts. */
export const buildWorkbook = ({ sheets, hiddenSheet = null, title, createdAt = new Date() }) => {
  const styles = createStyles();
  const all = hiddenSheet ? [...sheets, hiddenSheet] : sheets;
  const files = {};
  const types = [];
  let chartCount = 0;
  let drawingCount = 0;
  let hasPicture = false;
  all.forEach((sheet, index) => {
    const hasDrawing = Boolean(sheet.picture || sheet.charts.length);
    files[`xl/worksheets/sheet${index + 1}.xml`] = sheetXml(sheet, styles, hasDrawing, index === 0);
    types.push([`/xl/worksheets/sheet${index + 1}.xml`, "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"]);
    if (!hasDrawing) return;
    drawingCount += 1;
    const relations = [];
    const parts = [];
    if (sheet.picture) {
      hasPicture = true;
      files["xl/media/logo.png"] = sheet.picture.data;
      relations.push(["image", "../media/logo.png"]);
      parts.push(pictureAnchor(sheet.picture, `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="Logo" descr="${xmlEscape(sheet.picture.description)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>`));
    }
    sheet.charts.forEach((chart) => {
      chartCount += 1;
      files[`xl/charts/chart${chartCount}.xml`] = chartXml(chart);
      types.push([`/xl/charts/chart${chartCount}.xml`, "application/vnd.openxmlformats-officedocument.drawingml.chart+xml"]);
      relations.push(["chart", `../charts/chart${chartCount}.xml`]);
      parts.push(chartAnchor(chart, `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${relations.length + 1}" name="Gráfico ${chartCount}" descr="${xmlEscape(chart.name)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId${relations.length}"/></a:graphicData></a:graphic></xdr:graphicFrame>`));
    });
    files[`xl/drawings/drawing${drawingCount}.xml`] = `${XML}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}">${parts.join("")}</xdr:wsDr>`;
    files[`xl/drawings/_rels/drawing${drawingCount}.xml.rels`] = relsXml(relations);
    files[`xl/worksheets/_rels/sheet${index + 1}.xml.rels`] = relsXml([["drawing", `../drawings/drawing${drawingCount}.xml`]]);
    types.push([`/xl/drawings/drawing${drawingCount}.xml`, "application/vnd.openxmlformats-officedocument.drawing+xml"]);
  });

  const quoted = (name) => `'${name.replace(/'/g, "''")}'`;
  const absolute = (ref) => ref.replace(/([A-Z]+)(\d+)/g, "$$$1$$$2");
  const names = all.flatMap((sheet, index) => [
    sheet.filter && `<definedName name="_xlnm._FilterDatabase" localSheetId="${index}" hidden="1">${xmlEscape(quoted(sheet.name))}!${absolute(sheet.filter)}</definedName>`,
    sheet.printTitleRow !== null && `<definedName name="_xlnm.Print_Titles" localSheetId="${index}">${xmlEscape(quoted(sheet.name))}!$${sheet.printTitleRow + 1}:$${sheet.printTitleRow + 1}</definedName>`,
  ].filter(Boolean));
  files["xl/workbook.xml"] = `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="15000"/></bookViews><sheets>${
    all.map((sheet, i) => `<sheet name="${xmlEscape(sheet.name)}" sheetId="${i + 1}"${sheet === hiddenSheet ? ' state="hidden"' : ""} r:id="rId${i + 1}"/>`).join("")}</sheets>${
    names.length ? `<definedNames>${names.join("")}</definedNames>` : ""}</workbook>`;
  files["xl/_rels/workbook.xml.rels"] = relsXml([...all.map((_, i) => ["worksheet", `worksheets/sheet${i + 1}.xml`]), ["styles", "styles.xml"]]);
  files["xl/styles.xml"] = styles.toXml();
  files["_rels/.rels"] = relsXml([["officeDocument", "xl/workbook.xml"], ["http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties", "docProps/core.xml"]]);
  files["docProps/core.xml"] = `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xmlEscape(title)}</dc:title><dc:creator>JJXCAPITAL</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${createdAt.toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`;
  files["[Content_Types].xml"] = `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${hasPicture ? '<Default Extension="png" ContentType="image/png"/>' : ""}<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${
    types.map(([part, type]) => `<Override PartName="${part}" ContentType="${type}"/>`).join("")}</Types>`;

  // The content types part must come first.
  const order = ["[Content_Types].xml", "_rels/.rels", ...Object.keys(files).filter((key) => key !== "[Content_Types].xml" && key !== "_rels/.rels")];
  // Copied into this realm's Uint8Array because the zip library checks the constructor.
  return zipSync(Object.fromEntries(order.map((key) => [key, typeof files[key] === "string" ? strToU8(files[key]) : files[key]])), { level: 6 });
};
