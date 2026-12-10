// ─── Export PowerPoint (v0.31, vue stratégique lot 2) ────────────────────────────
//
// Un .pptx est, comme un .xlsx, un zip de fichiers XML (OOXML) : même bibliothèque
// (fflate), aucune dépendance nouvelle — donc rien de neuf pour la politique de
// sécurité du fichier, le SBOM ni l'homologation.
//
// Deux parties :
//   1. pertPptxBuild(deck) — un écrivain GÉNÉRIQUE et minimal : diapositives 16/9,
//      formes natives (rectangle, rectangle arrondi, losange), connecteurs fléchés,
//      zones de texte à plusieurs mises en forme, tableaux. Coordonnées en pixels d'une
//      diapositive de 1280 × 720 (96 ppp : 1 px = 9525 EMU).
//   2. pertBuildStrategyDeck() — le déroulé de restitution de la vue stratégique, tiré
//      de la MÊME scène que la fenêtre (pertStratScene) : la diapositive ne peut pas
//      dire autre chose que l'écran.
//
// PIÈGE OOXML (même famille que l'export Excel) : l'ordre des éléments est imposé par le
// schéma ; PowerPoint refuse un fichier qui s'en écarte, souvent sans dire où. L'ordre
// écrit ici est celui du schéma — ne pas y insérer un élément « au plus commode ».
// Les formes sont des FORMES, pas une image : le pilote peut déplacer une étiquette ou
// annoter avant la réunion (décision Q5 de la proposition).

const PERT_PPTX_EMU = 9525;                 // EMU par pixel (96 ppp)
const PERT_PPTX_W = 1280, PERT_PPTX_H = 720;

function pertPptxEsc(s) {
  const t = window.pertStripControls ? pertStripControls(String(s == null ? "" : s)) : String(s == null ? "" : s);
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
const pertPptxE = (px) => Math.round(px * PERT_PPTX_EMU);
const pertPptxHex = (c) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(c || "");
  if (m) return m[1].toUpperCase();
  const r = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(c || "");
  if (r) return [r[1], r[2], r[3]].map(v => ("0" + Number(v).toString(16)).slice(-2)).join("").toUpperCase();
  return "000000";
};

const PERT_PPTX_NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
  + 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
  + 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';

// ── Formes ──────────────────────────────────────────────────────────────────────

function pertPptxFill(c) {
  return c ? '<a:solidFill><a:srgbClr val="' + pertPptxHex(c) + '"/></a:solidFill>' : "<a:noFill/>";
}
function pertPptxLn(c, wPx, dash, arrow) {
  if (!c || !wPx) return '<a:ln><a:noFill/></a:ln>';
  return '<a:ln w="' + pertPptxE(wPx) + '">' + pertPptxFill(c)
    + (dash ? '<a:prstDash val="dash"/>' : "")
    + (arrow ? '<a:tailEnd type="triangle" w="med" len="med"/>' : "")
    + "</a:ln>";
}
// Paragraphe à plusieurs « runs » ; size en points.
function pertPptxPara(runs, size, align) {
  return '<a:p><a:pPr algn="' + (align || "l") + '"/>'
    + runs.map(r => '<a:r><a:rPr lang="fr-FR" sz="' + Math.round((r.size || size) * 100) + '"'
      + (r.bold ? ' b="1"' : "") + (r.italic ? ' i="1"' : "") + ' dirty="0">'
      + pertPptxFill(r.color || "#17202E")
      // Police TOUJOURS explicite : sans elle, un lecteur peut prolonger celle du run
      // précédent (vu avec LibreOffice : le nom d'un jalon passait en chasse fixe).
      + (r.mono ? '<a:latin typeface="Consolas"/>' : '<a:latin typeface="+mn-lt"/>')
      + "</a:rPr><a:t>" + pertPptxEsc(r.t) + "</a:t></a:r>").join("")
    + '<a:endParaRPr lang="fr-FR" sz="' + Math.round(size * 100) + '" dirty="0"/></a:p>';
}
function pertPptxTxBody(paras, opts) {
  opts = opts || {};
  return '<p:txBody><a:bodyPr wrap="' + (opts.wrap ? "square" : "none") + '" lIns="' + pertPptxE(opts.ins || 0)
    + '" tIns="0" rIns="' + pertPptxE(opts.ins || 0) + '" bIns="0" rtlCol="0" anchor="' + (opts.anchor || "ctr")
    + '"><a:noAutofit/></a:bodyPr><a:lstStyle/>' + paras.join("") + "</p:txBody>";
}

// Une forme : { k:"shape", geom, x, y, w, h, fill, stroke, sw, paras?, txt? } ; texte
// éventuel centré verticalement. id = identifiant unique dans la diapositive.
function pertPptxShape(sh, id) {
  const geom = sh.geom || "rect";
  const adj = geom === "roundRect" ? '<a:avLst><a:gd name="adj" fmla="val ' + (sh.radius || 8000) + '"/></a:avLst>' : "<a:avLst/>";
  return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + pertPptxEsc(sh.name || ("Forme " + id)) + '"'
    + (sh.descr ? ' descr="' + pertPptxEsc(sh.descr) + '"' : "") + '/><p:cNvSpPr'
    + (sh.textBox ? ' txBox="1"' : "") + '/><p:nvPr/></p:nvSpPr>'
    + '<p:spPr><a:xfrm><a:off x="' + pertPptxE(sh.x) + '" y="' + pertPptxE(sh.y) + '"/><a:ext cx="'
    + pertPptxE(Math.max(sh.w, 0.5)) + '" cy="' + pertPptxE(Math.max(sh.h, 0.5)) + '"/></a:xfrm>'
    + '<a:prstGeom prst="' + geom + '">' + adj + "</a:prstGeom>"
    + pertPptxFill(sh.fill) + pertPptxLn(sh.stroke, sh.sw, sh.dash, false) + "</p:spPr>"
    + pertPptxTxBody(sh.paras || ['<a:p><a:endParaRPr lang="fr-FR" dirty="0"/></a:p>'],
                     { anchor: sh.anchor || "ctr", wrap: !!sh.wrap, ins: sh.ins })
    + "</p:sp>";
}

// Un segment de connecteur (droit). Les connecteurs PowerPoint vont d'un coin à l'autre
// de leur cadre : un segment « vers la gauche » ou « vers le haut » se décrit par un
// retournement (flipH / flipV), jamais par une largeur négative.
function pertPptxSeg(x1, y1, x2, y2, st, id) {
  const fh = x2 < x1, fv = y2 < y1;
  return '<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="' + id + '" name="Lien ' + id + '"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr>'
    + "<p:spPr><a:xfrm" + (fh ? ' flipH="1"' : "") + (fv ? ' flipV="1"' : "") + '><a:off x="' + pertPptxE(Math.min(x1, x2))
    + '" y="' + pertPptxE(Math.min(y1, y2)) + '"/><a:ext cx="' + pertPptxE(Math.abs(x2 - x1)) + '" cy="'
    + pertPptxE(Math.abs(y2 - y1)) + '"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom>'
    + pertPptxLn(st.stroke, st.sw, st.dash, st.arrow) + "</p:spPr></p:cxnSp>";
}

// Tableau : { k:"table", x, y, cols:[largeurs px], rows:[[{ t, bold, color, fill, align }]], size, rowH,
// rowHs? } — rowHs (facultatif, v0.32) donne la hauteur de CHAQUE ligne : un commentaire
// de revue peut occuper plusieurs lignes de texte.
function pertPptxTable(tb, id) {
  const w = tb.cols.reduce((a, b) => a + b, 0);
  const rowH = tb.rowH || 24;
  const hOf = (i) => (tb.rowHs && tb.rowHs[i]) || rowH;
  const ln = (side) => '<a:' + side + ' w="' + pertPptxE(0.75) + '"><a:solidFill><a:srgbClr val="D2D9E2"/></a:solidFill></a:' + side + ">";
  return '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="' + id + '" name="Tableau ' + id + '"/>'
    + '<p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>'
    + '<p:xfrm><a:off x="' + pertPptxE(tb.x) + '" y="' + pertPptxE(tb.y) + '"/><a:ext cx="' + pertPptxE(w)
    + '" cy="' + pertPptxE(tb.rows.reduce((a, r, i) => a + hOf(i), 0)) + '"/></p:xfrm>'
    + '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl>'
    + '<a:tblPr firstRow="1" bandRow="0"/><a:tblGrid>'
    + tb.cols.map(c => '<a:gridCol w="' + pertPptxE(c) + '"/>').join("") + "</a:tblGrid>"
    + tb.rows.map((row, ri) => '<a:tr h="' + pertPptxE(hOf(ri)) + '">' + row.map(c => {
      // Un texte à plusieurs lignes (commentaire de revue) = un paragraphe par ligne : un
      // saut de ligne laissé dans <a:t> n'est pas rendu comme tel par tous les lecteurs.
      const paras = Array.isArray(c.runs) ? [pertPptxPara(c.runs, tb.size || 10.5, c.align || "l")]
        : String(c.t == null ? "" : c.t).split(String.fromCharCode(10)).map(line =>
            pertPptxPara([{ t: line, bold: c.bold, color: c.color, mono: c.mono }], tb.size || 10.5, c.align || "l"));
      return '<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>' + paras.join("")
        + '</a:txBody><a:tcPr marL="' + pertPptxE(6) + '" marR="' + pertPptxE(6) + '" marT="' + pertPptxE(3)
        + '" marB="' + pertPptxE(3) + '" anchor="ctr">' + ln("lnL") + ln("lnR") + ln("lnT") + ln("lnB")
        + pertPptxFill(c.fill || null) + "</a:tcPr></a:tc>";
    }).join("") + "</a:tr>").join("")
    + "</a:tbl></a:graphicData></a:graphic></p:graphicFrame>";
}

function pertPptxSlideXml(slide) {
  let id = 2;
  const parts = [];
  (slide.shapes || []).forEach(sh => {
    if (sh.k === "line") {
      const pts = sh.pts;
      for (let i = 0; i + 1 < pts.length; i++) {
        const last = i + 2 === pts.length;
        if (Math.abs(pts[i][0] - pts[i + 1][0]) < 0.01 && Math.abs(pts[i][1] - pts[i + 1][1]) < 0.01) continue;
        parts.push(pertPptxSeg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1],
          { stroke: sh.stroke, sw: sh.sw, dash: sh.dash, arrow: sh.arrow && last }, id++));
      }
    } else if (sh.k === "table") {
      parts.push(pertPptxTable(sh, id++));
    } else {
      parts.push(pertPptxShape(sh, id++));
    }
  });
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + "<p:sld " + PERT_PPTX_NS + "><p:cSld><p:bg><p:bgPr>" + pertPptxFill(slide.bg || "#FFFFFF")
    + "<a:effectLst/></p:bgPr></p:bg><p:spTree>"
    + '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
    + '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
    + parts.join("") + "</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>";
}

// ── Le paquet ───────────────────────────────────────────────────────────────────

function pertPptxThemeXml() {
  const sch = [["dk1", '<a:sysClr val="windowText" lastClr="000000"/>'], ["lt1", '<a:sysClr val="window" lastClr="FFFFFF"/>'],
    ["dk2", '<a:srgbClr val="17202E"/>'], ["lt2", '<a:srgbClr val="E9EDF2"/>'], ["accent1", '<a:srgbClr val="3A66A8"/>'],
    ["accent2", '<a:srgbClr val="C27C00"/>'], ["accent3", '<a:srgbClr val="23788A"/>'], ["accent4", '<a:srgbClr val="6653A8"/>'],
    ["accent5", '<a:srgbClr val="2C7A4B"/>'], ["accent6", '<a:srgbClr val="BF3326"/>'], ["hlink", '<a:srgbClr val="3A66A8"/>'],
    ["folHlink", '<a:srgbClr val="6653A8"/>']];
  const solid = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="PertFlow"><a:themeElements>'
    + '<a:clrScheme name="PertFlow">' + sch.map(([n, v]) => "<a:" + n + ">" + v + "</a:" + n + ">").join("") + "</a:clrScheme>"
    + '<a:fontScheme name="PertFlow"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>'
    + '<a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>'
    + '<a:fmtScheme name="PertFlow"><a:fillStyleLst>' + solid + solid + solid + "</a:fillStyleLst>"
    + '<a:lnStyleLst>' + [6350, 12700, 19050].map(w => '<a:ln w="' + w + '"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>').join("") + "</a:lnStyleLst>"
    + "<a:effectStyleLst>" + "<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3) + "</a:effectStyleLst>"
    + "<a:bgFillStyleLst>" + solid + solid + solid + "</a:bgFillStyleLst></a:fmtScheme>"
    + "</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>";
}

function pertPptxMasterXml() {
  const lvl = '<a:lvl1pPr><a:defRPr sz="1800"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr>';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + "<p:sldMaster " + PERT_PPTX_NS + "><p:cSld><p:bg><p:bgRef idx=\"1001\"><a:schemeClr val=\"bg1\"/></p:bgRef></p:bg><p:spTree>"
    + '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
    + '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
    + "</p:spTree></p:cSld>"
    + '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>'
    + '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>'
    + "<p:txStyles><p:titleStyle>" + lvl + "</p:titleStyle><p:bodyStyle>" + lvl + "</p:bodyStyle><p:otherStyle>" + lvl + "</p:otherStyle></p:txStyles>"
    + "</p:sldMaster>";
}

function pertPptxLayoutXml() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + "<p:sldLayout " + PERT_PPTX_NS + ' type="blank" preserve="1"><p:cSld name="Vide"><p:spTree>'
    + '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
    + '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
    + "</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>";
}

const pertPptxRels = (items) => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
  + items.map(([id, type, target]) => '<Relationship Id="' + id + '" Type="http://schemas.openxmlformats.org/'
    + type + '" Target="' + target + '"/>').join("") + "</Relationships>";

// deck = { title, author, slides: [{ shapes: [...] }] } → Uint8Array (.pptx)
function pertPptxBuild(deck) {
  const n = deck.slides.length;
  const R = "officeDocument/2006/relationships/";
  const ct = "application/vnd.openxmlformats-officedocument.";
  const files = {};
  const S = fflate.strToU8;
  files["[Content_Types].xml"] = S('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/ppt/presentation.xml" ContentType="' + ct + 'presentationml.presentation.main+xml"/>'
    + '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="' + ct + 'presentationml.slideMaster+xml"/>'
    + '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="' + ct + 'presentationml.slideLayout+xml"/>'
    + '<Override PartName="/ppt/theme/theme1.xml" ContentType="' + ct + 'theme+xml"/>'
    + '<Override PartName="/ppt/presProps.xml" ContentType="' + ct + 'presentationml.presProps+xml"/>'
    + '<Override PartName="/ppt/viewProps.xml" ContentType="' + ct + 'presentationml.viewProps+xml"/>'
    + '<Override PartName="/ppt/tableStyles.xml" ContentType="' + ct + 'presentationml.tableStyles+xml"/>'
    + deck.slides.map((s, i) => '<Override PartName="/ppt/slides/slide' + (i + 1) + '.xml" ContentType="' + ct + 'presentationml.slide+xml"/>').join("")
    + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
    + '<Override PartName="/docProps/app.xml" ContentType="' + ct + 'extended-properties+xml"/>'
    + "</Types>");
  files["_rels/.rels"] = S(pertPptxRels([
    ["rId1", R + "officeDocument", "ppt/presentation.xml"],
    ["rId2", "package/2006/relationships/metadata/core-properties", "docProps/core.xml"],
    ["rId3", R + "extended-properties", "docProps/app.xml"]]));
  files["docProps/core.xml"] = S('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
    + 'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" '
    + 'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
    + "<dc:title>" + pertPptxEsc(deck.title || "") + "</dc:title><dc:creator>" + pertPptxEsc(deck.author || "PertFlow")
    + "</dc:creator></cp:coreProperties>");
  files["docProps/app.xml"] = S('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">'
    + "<Application>PertFlow</Application><Slides>" + n + "</Slides></Properties>");
  files["ppt/presentation.xml"] = S('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + "<p:presentation " + PERT_PPTX_NS + ' saveSubsetFonts="1">'
    + '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>'
    + "<p:sldIdLst>" + deck.slides.map((s, i) => '<p:sldId id="' + (256 + i) + '" r:id="rId' + (10 + i) + '"/>').join("") + "</p:sldIdLst>"
    + '<p:sldSz cx="' + pertPptxE(PERT_PPTX_W) + '" cy="' + pertPptxE(PERT_PPTX_H) + '"/>'
    + '<p:notesSz cx="6858000" cy="9144000"/></p:presentation>');
  files["ppt/_rels/presentation.xml.rels"] = S(pertPptxRels([
    ["rId1", R + "slideMaster", "slideMasters/slideMaster1.xml"],
    ["rId2", R + "theme", "theme/theme1.xml"],
    ["rId3", R + "presProps", "presProps.xml"],
    ["rId4", R + "viewProps", "viewProps.xml"],
    ["rId5", R + "tableStyles", "tableStyles.xml"]]
    .concat(deck.slides.map((s, i) => ["rId" + (10 + i), R + "slide", "slides/slide" + (i + 1) + ".xml"]))));
  files["ppt/presProps.xml"] = S('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentationPr ' + PERT_PPTX_NS + "/>");
  files["ppt/viewProps.xml"] = S('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:viewPr ' + PERT_PPTX_NS
    + '><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:gridSpacing cx="72008" cy="72008"/></p:viewPr>');
  files["ppt/tableStyles.xml"] = S('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>');
  files["ppt/theme/theme1.xml"] = S(pertPptxThemeXml());
  files["ppt/slideMasters/slideMaster1.xml"] = S(pertPptxMasterXml());
  files["ppt/slideMasters/_rels/slideMaster1.xml.rels"] = S(pertPptxRels([
    ["rId1", R + "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", R + "theme", "../theme/theme1.xml"]]));
  files["ppt/slideLayouts/slideLayout1.xml"] = S(pertPptxLayoutXml());
  files["ppt/slideLayouts/_rels/slideLayout1.xml.rels"] = S(pertPptxRels([
    ["rId1", R + "slideMaster", "../slideMasters/slideMaster1.xml"]]));
  deck.slides.forEach((s, i) => {
    files["ppt/slides/slide" + (i + 1) + ".xml"] = S(pertPptxSlideXml(s));
    files["ppt/slides/_rels/slide" + (i + 1) + ".xml.rels"] = S(pertPptxRels([
      ["rId1", R + "slideLayout", "../slideLayouts/slideLayout1.xml"]]));
  });
  return fflate.zipSync(files, { level: 6 });
}

// ─── Le déroulé de la vue stratégique ───────────────────────────────────────────

const PERT_PPTX_INK = "#17202E", PERT_PPTX_INK2 = "#566275", PERT_PPTX_RULE = "#D2D9E2";

// Texte libre posé à (x, y) : une zone de texte sans fond.
function pertPptxText(x, y, w, h, runs, size, align, anchor) {
  return { k: "shape", textBox: true, x: x, y: y, w: w, h: h, fill: null, stroke: null,
           paras: [pertPptxPara(runs, size, align || "l")], anchor: anchor || "t", wrap: true };
}

// En-tête et pied communs à chaque diapositive.
function pertStratSlideFrame(title, sub, ctx) {
  const sh = [
    pertPptxText(40, 22, 1200, 40, [{ t: title, bold: true, color: PERT_PPTX_INK }], 24),
    { k: "line", pts: [[40, 690], [1240, 690]], stroke: PERT_PPTX_RULE, sw: 1 },
    pertPptxText(40, 694, 900, 18, [{ t: ctx.footer, color: PERT_PPTX_INK2 }], 9),
    pertPptxText(1040, 694, 200, 18, [{ t: ctx.page + " / " + ctx.total, color: PERT_PPTX_INK2 }], 9, "r"),
  ];
  if (sub) sh.push(pertPptxText(40, 62, 1200, 36, [{ t: sub, color: PERT_PPTX_INK2 }], 11));
  return sh;
}

// La scène de la vue (mêmes formes que la fenêtre), mise à l'échelle dans la zone
// [x0, y0, w, h] de la diapositive. Les textes suivent l'échelle (en points).
function pertStratSceneShapes(sc, x0, y0, w, h) {
  const k = Math.min(w / sc.W, h / sc.H);
  const X = (v) => x0 + v * k, Y = (v) => y0 + v * k;
  const out = [];
  sc.items.forEach(it => {
    if (it.k === "rect") {
      out.push({ k: "shape", geom: it.rx ? "roundRect" : "rect", radius: 9000, x: X(it.x), y: Y(it.y), w: it.w * k, h: it.h * k,
                 fill: it.fill, stroke: it.stroke, sw: (it.sw || 0) * k, descr: it.title });
    } else if (it.k === "diamond") {
      out.push({ k: "shape", geom: "diamond", x: X(it.cx - it.r), y: Y(it.cy - it.r), w: 2 * it.r * k, h: 2 * it.r * k,
                 fill: it.fill, stroke: it.stroke, sw: it.sw * k });
    } else if (it.k === "line") {
      out.push({ k: "line", pts: it.pts.map(p => [X(p[0]), Y(p[1])]), stroke: it.stroke, sw: Math.max(it.sw * k, 0.75),
                 dash: it.dash, arrow: it.arrow });
    } else if (it.k === "text") {
      const pt = it.size * k * 0.75;                     // px de la scène → points
      const chars = it.runs.reduce((a, r) => a + r.t.length, 0);
      const tw = chars * it.size * 0.6 * k + 6, th = it.size * k * 1.5;
      const left = it.anchor === "end" ? X(it.x) - tw : (it.anchor === "middle" ? X(it.x) - tw / 2 : X(it.x));
      out.push(pertPptxText(left, Y(it.y) - it.size * k * 1.08, tw, th,
        it.runs.map(r => ({ t: r.t, color: r.color, bold: r.bold, mono: r.mono, size: r.mono ? pt * 0.92 : pt })),
        pt, it.anchor === "end" ? "r" : (it.anchor === "middle" ? "ctr" : "l"), "b"));
      // Liseré (libellé de jalon) : la zone de texte prend la couleur du fond.
      // Pas de retour à la ligne : la largeur n'est qu'estimée, et un lecteur dont la police
      // est plus large couperait le texte (« Mecaniqu / e », vu avec LibreOffice).
      out[out.length - 1].wrap = false;
    }
  });
  return out;
}

function pertStratDrawSlide(state, title, sub, ctx) {
  const model = pertStratModel(state);
  if (!model.ok || (!model.bars.length && !model.milestones.length)) return null;
  // Rangées agrandies (jusqu'à ~1,9 fois) tant que la vue tient dans la hauteur utile :
  // une vue courte n'occupe plus seulement le haut de la diapositive.
  const layout = pertStratLayout(model);
  let sc = null;
  for (const f of [1.9, 1.7, 1.5, 1.35, 1.2, 1.1, 1]) {
    sc = pertStratScene(model, layout, 1200, { row: Math.round(PERT_STRAT_SVG.row * f) });
    if (sc.H <= 578) break;
  }
  // Vue plus haute que la zone utile (retour d'essai du 26/11/2026) : la réduire à
  // l'échelle la rétrécissait aussi en LARGEUR, et la diapositive gardait une bande
  // blanche à droite. On la redessine alors sur une largeur proportionnée à sa hauteur
  // (même rapport que la zone 1200 × 578) : une fois réduite, elle occupe toute la
  // largeur. Deux passes, la hauteur pouvant bouger avec la largeur (jalons empilés).
  for (let i = 0; i < 2 && sc.H > 578 + 0.5; i++) {
    sc = pertStratScene(model, layout, Math.round(1200 * sc.H / 578), { row: PERT_STRAT_SVG.row });
  }
  return { model: model, shapes: pertStratSlideFrame(title, sub, ctx).concat(pertStratSceneShapes(sc, 40, 102, 1200, 578)) };
}

// Tableaux paginés : au plus `per` lignes de données par diapositive.
function pertStratTableSlides(title, sub, head, cols, rows, ctx, per, rowH) {
  const out = [];
  per = per || 14;
  rowH = rowH || 30;
  for (let i = 0; i < rows.length; i += per) {
    const part = rows.slice(i, i + per);
    const hdr = head.map(t => ({ t: t, bold: true, color: "#FFFFFF", fill: "#17202E" }));
    out.push({ shapes: pertStratSlideFrame(title + (rows.length > per ? " (" + (i / per + 1) + "/" + Math.ceil(rows.length / per) + ")" : ""), sub, ctx)
      .concat([{ k: "table", x: 40, y: 100, cols: cols, rows: [hdr].concat(part), size: 10.5, rowH: rowH }]) });
  }
  return out;
}

// Le déroulé : titre et chiffres clés · vue d'ensemble · stratégie · une page par lot ·
// jalons partagés · engagements non tenus (mode pilote) · découpage du travail (WBS).
function pertBuildStrategyDeck(state) {
  state = Object.assign({}, state || pertStratState);
  const meta = window.pertMeta || {};
  const pilot = state.mode !== "diffusion";
  const master = !!(window.pertAsmActive && pertAsmActive());
  const today = pertFormatDate(new Date());
  const planTitle = meta.title || "Planning";
  const modeTxt = pilot ? "Mode pilote — état réel" : "Mode diffusion — engagements";
  const ctx = { footer: planTitle + " · vue stratégique · " + today + " · " + modeTxt, page: 0, total: 0 };
  const slides = [];
  const push = (s) => { if (s) slides.push(s); };
  const base = { mode: state.mode, typed: state.typed };

  // 1. Titre et chiffres clés.
  const m2 = pertStratModel(Object.assign({ level: 2 }, base));
  const rows = window.pertSharedRows ? pertSharedRows() : [];
  const figures = [];
  if (master) figures.push([String(meta.assembly.lots.length), "lots intégrés"]);
  figures.push([String(rows.length), "jalons partagés"]);
  if (m2.ok) figures.push([m2.stats.tasks + " → " + m2.stats.bars, "tâches résumées en barres"]);
  if (pilot) figures.push([String(rows.filter(r => r.missed).length), "engagements non tenus"]);
  const title = { shapes: [
    { k: "shape", x: 0, y: 0, w: 1280, h: 8, fill: "#C27C00", stroke: null },
    pertPptxText(60, 170, 1160, 70, [{ t: planTitle, bold: true, color: PERT_PPTX_INK }], 40),
    pertPptxText(60, 245, 1160, 34, [{ t: "Vue stratégique — " + modeTxt, color: PERT_PPTX_INK2 }], 20),
    pertPptxText(60, 285, 1160, 26, [{ t: today + (master && meta.assembly.lots.some(l => l.synced_at)
      ? " · lots synchronisés le " + pertFormatStamp(meta.assembly.lots.map(l => l.synced_at).filter(Boolean).sort().slice(-1)[0]) : ""),
      color: PERT_PPTX_INK2 }], 14),
  ] };
  figures.forEach((f, i) => {
    const x = 60 + i * 290;
    title.shapes.push({ k: "shape", x: x, y: 380, w: 270, h: 3, fill: "#17202E", stroke: null });
    title.shapes.push(pertPptxText(x, 392, 270, 50, [{ t: f[0], bold: true, color: PERT_PPTX_INK }], 30));
    title.shapes.push(pertPptxText(x, 444, 270, 24, [{ t: f[1], color: PERT_PPTX_INK2 }], 13));
  });
  push(title);

  // Légende du rouge (mode pilote) : le taquet est la date d'engagement, le trait qui le
  // relie au losange est le glissement jusqu'à la date prévue.
  const red = pilot ? " En rouge : engagement non tenu — du taquet (date d'engagement) au losange (date prévue)." : "";
  // 2. Vue d'ensemble, 3. stratégie.
  const s1 = pertStratDrawSlide(Object.assign({ level: 1 }, base), "Vue d'ensemble", "Une bande par lot, du début de sa première tâche à la fin de sa dernière ; les jalons partagés et du pilote." + red, ctx);
  if (s1) push({ shapes: s1.shapes });
  const s2 = pertStratDrawSlide(Object.assign({ level: 2 }, base), "La stratégie",
    "Couloirs par lot et par groupe ; chaque barre résume les tâches d'une macro-tâche. Pointillés orangés : dépendance par un jalon partagé." + red, ctx);
  if (s2) push({ shapes: s2.shapes });
  // 4. Une page par lot.
  if (master) {
    meta.assembly.lots.forEach(l => {
      const s3 = pertStratDrawSlide(Object.assign({ level: 3, lot: l.lot_id }, base), "Lot « " + (l.title || "Lot") + " »",
        "Toutes ses tâches ; en tête, les jalons d'autres plannings qu'il attend ou qui l'attendent (« Interfaces »)."
        + (l.revision ? " Révision " + l.revision + " intégrée." : "") + red, ctx);
      if (s3) push({ shapes: s3.shapes });
    });
  }
  // 5. Les jalons partagés.
  if (rows.length) {
    const unit = meta.unit || "j";
    const head = pilot ? ["Type", "Jalon", "Propriétaire", "Attendu par", "Engagement", "Prévu", "Écart"]
                       : ["Type", "Jalon", "Propriétaire", "Attendu par", "Engagement"];
    const cols = pilot ? [80, 290, 180, 260, 125, 115, 150] : [90, 380, 230, 330, 170];
    const data = rows.map(r => {
      const ink = pilot && r.missed ? "#BF3326" : PERT_PPTX_INK;
      const cells = [
        { runs: [{ t: r.tag ? r.tag.label : "—", color: r.tag ? r.tag.color : PERT_PPTX_INK2, bold: !!r.tag, mono: true }] },
        { t: r.label, bold: true, color: ink }, { t: r.owner }, { t: r.consumers.join(", ") || "—" },
        { t: r.dueLabel, align: "r" }];
      if (pilot) {
        cells.push({ t: r.fed ? pertIsoToLabel(r.efISO) : "—", align: "r" });
        cells.push({ t: r.fed ? pertSharedGapText(r.gap) : "non alimenté", color: ink, align: "r",
                     fill: r.missed ? "#FBE5E2" : null });
      }
      return cells;
    });
    pertStratTableSlides("Les jalons partagés", pilot ? "Dans l'ordre des engagements. Écart = date prévue − engagement (" + unit + ")."
      : "Dans l'ordre des engagements.", head, cols, data, ctx).forEach(push);
  }
  // 6. Les engagements non tenus (mode pilote).
  if (pilot) {
    const missed = rows.filter(r => r.missed);
    if (missed.length) {
      pertStratTableSlides("Les engagements non tenus", "Et ce qui fixe leur date : la chaîne des prédécesseurs déterminants, c'est là qu'il faut agir.",
        ["Jalon", "Propriétaire", "Engagement", "Prévu", "Écart", "Ce qui fixe la date"], [230, 150, 125, 105, 120, 470],
        missed.map(r => [{ t: (r.tag ? r.tag.label + " " : "") + r.label, bold: true, color: "#BF3326" }, { t: r.owner },
          { t: r.dueLabel, align: "r" }, { t: pertIsoToLabel(r.efISO), align: "r" },
          { t: pertSharedGapText(r.gap), color: "#BF3326", align: "r", fill: "#FBE5E2" },
          { t: window.pertCollabChainText ? pertCollabChainText(r.node) : "" }]), ctx, 10).forEach(push);
    }
  }
  // 7. Le découpage du travail (WBS, v0.33) : lot > groupe > macro-tâche > tâche, en fin de
  // déroulé (c'est une annexe de référence, pas un message). Un niveau n'est écrit qu'à son
  // premier rang — et de nouveau en tête de chaque page, sans quoi une page commencerait
  // par des cellules vides. Colonne Lot omise hors planning maître (elle serait constante).
  const wbs = window.pertStratWbs ? pertStratWbs() : { rows: [] };
  if (wbs.rows.length) {
    const unitTxt = { j: "j", sem: "sem", mois: "mois" }[meta.unit] || "j";
    const head = (wbs.master ? ["N°", "Lot"] : ["N°"]).concat(["Groupe", "Macro-tâche", "Tâche", "Durée", "Responsable"]);
    const cols = wbs.master ? [90, 160, 160, 210, 320, 80, 180] : [90, 200, 250, 400, 80, 180];
    const per = 18;
    const levels = wbs.master ? ["lot", "group", "macro"] : ["group", "macro"];
    const data = wbs.rows.map((r, i) => {
      const prev = i % per === 0 ? null : wbs.rows[i - 1];
      // Un niveau se répète tant que ses parents sont identiques (même chemin).
      let same = !!prev;
      const lvl = levels.map(k => {
        same = same && prev[k] === r[k];
        const empty = k === "group" ? "Sans groupe" : (k === "macro" ? "—" : "");
        return same ? { t: "" } : { t: r[k] || empty, bold: k !== "macro" || !!r[k],
                                    color: r[k] ? PERT_PPTX_INK : PERT_PPTX_INK2 };
      });
      return [{ t: r.code, mono: true, color: PERT_PPTX_INK2 }].concat(lvl).concat([
        { t: r.task }, { t: String(r.duration).replace(".", ",") + " " + unitTxt, align: "r" },
        { t: r.responsible || "—", color: r.responsible ? PERT_PPTX_INK : PERT_PPTX_INK2 }]);
    });
    pertStratTableSlides("Le découpage du travail", "Toutes les tâches, rangées par " + (wbs.master ? "lot, " : "")
      + "groupe et macro-tâche, dans l'ordre où le travail se déroule. Une tâche sans macro-tâche est numérotée directement sous son groupe.",
      head, cols, data, ctx, per, 27).forEach(push);
  }
  // Numérotation : le pied de chaque diapositive porte « n / total ».
  slides.forEach((s, i) => {
    s.shapes.forEach(sh => {
      if (sh.paras && sh.paras.length === 1 && sh.paras[0].indexOf("<a:t>0 / 0</a:t>") !== -1) {
        sh.paras = [sh.paras[0].replace("<a:t>0 / 0</a:t>", "<a:t>" + (i + 1) + " / " + slides.length + "</a:t>")];
      }
    });
  });
  return { title: planTitle + " — vue stratégique", author: (window.pertMetaAuthor && pertMetaAuthor()) || "PertFlow", slides: slides };
}

function pertExportStrategyPptx() {
  if (window.pertRecalc) pertRecalc();
  const deck = pertBuildStrategyDeck(pertStratState);
  if (deck.slides.length < 2) { showToast("Rien à exporter : le planning ne contient encore aucune tâche", true); return; }
  const u8 = pertPptxBuild(deck);
  const name = (window.pertProjectFilename ? pertProjectFilename() : "pertflow") + "_vue_strategique"
    + (pertStratState.mode === "diffusion" ? "_diffusion" : "") + ".pptx";
  pertDownloadBlob(u8, name, "application/vnd.openxmlformats-officedocument.presentationml.presentation");
  showToast("Vue stratégique exportée : " + name + " (" + deck.slides.length + " diapositives)");
}

window.pertPptxBuild = pertPptxBuild;
window.pertBuildStrategyDeck = pertBuildStrategyDeck;
window.pertExportStrategyPptx = pertExportStrategyPptx;
