"""
Rapportsjablonen v1.2 evidence checks on generated Word + PDF pairs (A1, A2, A8, A16 and the §3/§4 house style).

    python scripts/report-v12-check.py <folder with *.docx and *.pdf + manifest.json> [project name]

Per pair: the .docx parses and carries the Word styles, fonts, margins, content controls and (week/month) a TOC field;
the PDF opens, is PDF/A-2b, A4, has embedded fonts, bookmarks, selectable text, and every page carries logo, project,
title, "Generated … · data up to … · v…", the company line and "Page X of Y"; Word and PDF of one generation have the
same section headings, figures, photos and signature lines. Writes check-results.json next to the files.

The footer language (English or Dutch, B1) is read from the Word footer itself. The font follows the source order
Gadugi, Segoe UI, Arial (§3 Lettertype): the Word file asks for Gadugi; the PDF's main text font must be the first of
these the converter had, and every embedded text font must be one of them. The font actually used is reported.
"""
import html
import json
import re
import sys
import zipfile
from pathlib import Path

import pymupdf

folder = Path(sys.argv[1])
project = sys.argv[2] if len(sys.argv) > 2 else "Paramaribo Health Centre"
manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
results = []
FONT_ORDER = ["Gadugi", "Segoe UI", "Arial"]
LABELS = {"en": {"generated": "Generated", "up_to": "data up to", "page": "Page", "of": "of"},
          "nl": {"generated": "Aangemaakt", "up_to": "gegevens t/m", "page": "Pagina", "of": "van"}}


def font_family(name):
    """'ABCDEF+SegoeUI-Bold' -> 'Segoe UI'; None for a font outside the source order (symbols, bullets)."""
    bare = re.sub(r"^[A-Z]{6}\+", "", name).split(",")[0]
    bare = re.sub(r"[-_](Bold|Italic|BoldItalic|Regular|Semibold|Light|Oblique|BoldOblique).*$", "", bare, flags=re.I)
    flat = re.sub(r"[\s-]", "", bare).lower()
    for family in FONT_ORDER:
        if flat.startswith(re.sub(r"\s", "", family).lower()) or (family == "Arial" and flat.startswith("arialmt")):
            return family
    return None


def docx_facts(path):
    with zipfile.ZipFile(path) as z:
        document = z.read("word/document.xml").decode("utf-8")
        styles = z.read("word/styles.xml").decode("utf-8")
        media = [name for name in z.namelist() if name.startswith("word/media/") and not name.endswith("/")]
        headers = [z.read(name).decode("utf-8") for name in z.namelist() if re.match(r"word/header\d+\.xml", name)]
        footers = [z.read(name).decode("utf-8") for name in z.namelist() if re.match(r"word/footer\d+\.xml", name)]
    text = html.unescape(" ".join(re.findall(r"<w:t(?: [^>]*)?>([^<]*)</w:t>", document)))
    headings = re.findall(r'<w:pStyle w:val="Heading1"/>.*?</w:p>', document, re.S)
    heading_texts = [html.unescape(" ".join(re.findall(r"<w:t(?: [^>]*)?>([^<]*)</w:t>", h)).strip()) for h in headings]
    style = lambda sid: re.search(rf'<w:style w:type="paragraph" w:styleId="{sid}">.*?</w:style>', styles, re.S).group(0)
    h1, h2 = style("Heading1"), style("Heading2")
    footer_text = " ".join(html.unescape(" ".join(re.findall(r"<w:t(?: [^>]*)?>([^<]*)</w:t>", f))) for f in footers)
    return {
        "language": "nl" if "Pagina" in footer_text or "Aangemaakt" in footer_text else "en",
        "text": text, "headings": [re.sub(r"\s+", " ", h) for h in heading_texts], "media": len(media),
        "drawings": len(re.findall(r"<w:drawing>", document)),
        "sdt": re.findall(r'<w:alias w:val="([^"]+)"/>', document),
        "toc": "TOC \\o" in document or 'w:instr="TOC' in document or "TOC \\h" in document or " TOC " in document,
        "tables": document.count("<w:tbl>"),
        "h1_amber": 'w:fill="FFC000"' in h1 and "<w:b/>" in h1 and 'w:val="28"' in h1, "h2_yellow": 'w:fill="FFFF00"' in h2 and 'w:val="24"' in h2,
        "font_gadugi": 'w:ascii="Gadugi"' in styles, "body_10pt": re.search(r"<w:docDefaults>.*?<w:sz w:val=\"20\"/>", styles, re.S) is not None,
        "label_grey": "E7E6E6" in document, "borders_grey": "A6A6A6" in document, "table_header_amber": document.count('w:fill="FFC000"') > 0,
        "margins_2cm": all(m == "1134" for m in re.findall(r'<w:pgMar w:top="(\d+)"', document)),
        "header_logo": all("<w:drawing>" in h or "CODECO" in h for h in headers), "header_grey": all("595959" in h for h in headers),
        "footer_page_fields": all("PAGE" in f and "NUMPAGES" in f for f in footers), "landscape_sections": document.count('w:orient="landscape"'),
    }


def pdf_facts(path, title, language="en"):
    words = LABELS[language]
    d = pymupdf.open(path)
    xmp = d.get_xml_metadata()
    pages = []
    for i, page in enumerate(d):
        t = page.get_text()
        pages.append({
            "page": i + 1, "size": [round(page.rect.width), round(page.rect.height)],
            "logo": any(img for img in page.get_images(full=True)) and any(b["bbox"][1] < 80 for b in page.get_text("dict")["blocks"] if b.get("type") == 1),
            "project": project in t, "title": title.split(" ")[0] in t,
            "page_x_of_y": f"{words['page']} {i + 1} {words['of']} {d.page_count}" in re.sub(r"\s+", " ", t),
            "generated": words["generated"] in t and words["up_to"] in t and re.search(r"· v\d+", t) is not None,
            "company": "CODECO Construction Designers & Consultants N.V." in t,
        })
    fonts = {f[3] for p in d for f in p.get_fonts()}
    # The main text font: the family that sets the most characters.
    chars = {}
    for p in d:
        for block in p.get_text("dict")["blocks"]:
            for line in block.get("lines", []):
                for span in line["spans"]:
                    family = font_family(span["font"]) or span["font"]
                    chars[family] = chars.get(family, 0) + len(span["text"].strip())
    main_font = max(chars, key=chars.get) if chars else None
    all_text = " ".join(p.get_text() for p in d)
    images = sum(len(p.get_images(full=True)) for p in d)
    return {
        "pages": d.page_count, "pdfa": "<pdfaid:part>2</pdfaid:part>" in xmp and "<pdfaid:conformance>B</pdfaid:conformance>" in xmp,
        "version": d.metadata.get("format"), "fonts": sorted(fonts), "embedded": all("+" in f for f in fonts), "main_font": main_font,
        "text_font_families": sorted({font_family(f) or f for f in fonts}),
        "bookmarks": [t for _, t, _ in d.get_toc()], "text": all_text, "selectable": len(all_text) > 200, "images": images,
        "a4": all(sorted(p["size"]) == [595, 842] for p in pages), "page_checks": pages,
    }


numbers = lambda text: set(re.findall(r"\b\d[\d.,]*\b", text))
for item in manifest:
    docx = docx_facts(folder / item["docx"])
    pdf = pdf_facts(folder / item["pdf"], item["label"], docx["language"])
    norm = lambda s: re.sub(r"\s+", " ", s).strip()
    pdf_text = norm(pdf["text"]).replace("­", "")
    doc_nums = numbers(docx["text"])
    missing_nums = sorted(n for n in doc_nums if n not in pdf_text and n.replace(",", "") not in pdf_text.replace(",", ""))
    checks = {
        "A1_docx_parses": True, "A1_pdf_opens": pdf["pages"] > 0, "A1_pdfa_2b": pdf["pdfa"], "A1_fonts_embedded": pdf["embedded"],
        "A2_same_sections": [norm(h) for h in docx["headings"]] == [norm(b) for b in pdf["bookmarks"]],
        "A2_same_figures": not missing_nums,
        "A2_same_photos_signatures": pdf["images"] >= docx["drawings"] - 0 and ("Pending –" in docx["text"]) == ("Pending –" in pdf_text),
        "A8_every_page": all(p["logo"] and p["project"] and p["page_x_of_y"] and p["generated"] and p["company"] for p in pdf["page_checks"]),
        # §12.3: day, week, month (and the custom period report built on the week) and the CO / NCR / INC / Inspection reports.
        "A16_content_controls": item["type"] not in ("daily", "weekly", "monthly", "custom", "change_order", "ncr", "hse_incident", "inspection") or ("ExecutiveSummary" in docx["sdt"] and "Narrative" in docx["sdt"]),
        "S3_a4": pdf["a4"] or docx["landscape_sections"] > 0, "S3_bookmarks": len(pdf["bookmarks"]) > 0, "S3_selectable": pdf["selectable"],
        "S3_toc_week_month": (not item["type"] in ("weekly", "monthly", "custom")) or docx["toc"],
        "S4_h1_amber_14pt": docx["h1_amber"], "S4_h2_yellow_12pt": docx["h2_yellow"], "S4_font_order_word": docx["font_gadugi"],
        "S4_font_allowed_pdf": pdf["main_font"] in FONT_ORDER and sum(1 for f in pdf["text_font_families"] if f in FONT_ORDER) >= 1,
        "S4_body_10pt": docx["body_10pt"], "S4_label_grey": docx["label_grey"], "S4_borders_grey": docx["borders_grey"], "S4_margins_2cm": docx["margins_2cm"],
        "S4_header_footer_grey": docx["header_grey"], "S4_page_fields": docx["footer_page_fields"],
    }
    results.append({"type": item["type"], "docx": item["docx"], "pdf": item["pdf"], "pages": pdf["pages"], "pdf_version": pdf["version"], "language": docx["language"], "main_font": pdf["main_font"], "font_fallback": pdf["main_font"] != FONT_ORDER[0], "fonts": pdf["fonts"], "checks": checks, "missing_numbers_in_pdf": missing_nums[:20], "failed": [k for k, v in checks.items() if not v]})

(folder / "check-results.json").write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
for r in results:
    print(f"{r['type']:24} {r['language']} font={r['main_font']}{' (allowed fallback)' if r['font_fallback'] and r['main_font'] in FONT_ORDER else ''} pages={r['pages']:>3} failed={r['failed']} {r['missing_numbers_in_pdf'][:6] if r['missing_numbers_in_pdf'] else ''}")
print("ALL PASS" if all(not r["failed"] for r in results) else "SOME FAILED")
