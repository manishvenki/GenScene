"""Document extraction service supporting PDF, DOCX, XLSX, CSV, PPTX, and TXT.

Strictly extracts factual content from the provided files without inventing data.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any
import fitz  # PyMuPDF
from docx import Document as DocxDocument
import openpyxl
import pandas as pd
from pptx import Presentation


def _safe_str(value: Any) -> str:
    if value is None:
        return ""
    try:
        if pd.isna(value):
            return ""
    except Exception:
        pass
    return str(value).strip()


def extract_pdf(file_path: Path) -> dict[str, Any]:
    doc = fitz.open(str(file_path))
    pages = []
    headings = []
    tables_out = []
    full_text_parts = []

    for idx, page in enumerate(doc):
        page_num = idx + 1
        page_dict = page.get_text("dict")
        paragraphs = []
        page_headings = []
        font_sizes = []
        for block in page_dict.get("blocks", []):
            if block.get("type") != 0:
                continue
            for line in block.get("lines", []):
                spans = line.get("spans", [])
                line_text = "".join(s.get("text", "") for s in spans).strip()
                if not line_text:
                    continue
                max_sz = max((s.get("size", 10) for s in spans), default=10)
                is_bold = any("Bold" in s.get("font", "") or (s.get("flags", 0) & 16) for s in spans)
                font_sizes.append(max_sz)
                paragraphs.append(line_text)
                if max_sz >= 13 or (is_bold and len(line_text) < 100 and not line_text.endswith(".")):
                    page_headings.append(line_text)
                    headings.append({"page": page_num, "text": line_text})

        # Table extraction when supported
        page_tables = []
        try:
            tf = page.find_tables()
            for t in tf.tables:
                rows = t.extract()
                cleaned = [[_safe_str(c) for c in r] for r in rows if any(_safe_str(c) for c in r)]
                if cleaned:
                    page_tables.append(cleaned)
                    tables_out.append({"page": page_num, "rows": cleaned[:50], "rowCount": len(cleaned)})
        except Exception:
            pass

        text = page.get_text("text").strip()
        if text:
            full_text_parts.append(f"--- Page {page_num} ---\n{text}")
        pages.append({
            "pageNumber": page_num,
            "headings": page_headings,
            "text": text,
            "paragraphCount": len(paragraphs),
            "tableCount": len(page_tables),
            "tables": page_tables[:10],
        })

    doc_meta = doc.metadata or {}
    page_count = len(doc)
    doc.close()

    return {
        "fileType": "pdf",
        "metadata": {
            "title": doc_meta.get("title") or file_path.stem,
            "author": doc_meta.get("author") or "",
            "pageCount": page_count,
        },
        "sections": pages,
        "headings": headings[:100],
        "tables": tables_out[:30],
        "summaryStats": {
            "pages": page_count,
            "headings": len(headings),
            "tables": len(tables_out),
            "wordCount": len(" ".join(full_text_parts).split()),
        },
        "recommendations": [
            "Complete document overview video",
            "Executive briefing slide deck" if page_count > 1 else "Concise explainer",
        ],
        "fullText": "\n\n".join(full_text_parts)[:60000],
    }


def extract_docx(file_path: Path) -> dict[str, Any]:
    doc = DocxDocument(str(file_path))
    sections: list[dict[str, Any]] = []
    current_section: dict[str, Any] = {"title": "Overview", "paragraphs": [], "lists": []}
    headings: list[dict[str, Any]] = []
    tables_out: list[dict[str, Any]] = []
    full_text_parts: list[str] = []

    for para in doc.paragraphs:
        text = para.text.strip()
        if not text:
            continue
        style_name = (para.style.name if para.style else "").lower()
        if "heading" in style_name or "title" in style_name:
            if current_section["paragraphs"] or current_section["lists"]:
                sections.append(current_section)
            current_section = {"title": text, "paragraphs": [], "lists": []}
            headings.append({"level": style_name, "text": text})
            full_text_parts.append(f"\n## {text}")
        elif "list" in style_name or text.startswith(("•", "- ", "[ ] ")):
            current_section["lists"].append(text)
            full_text_parts.append(f"- {text}")
        else:
            current_section["paragraphs"].append(text)
            full_text_parts.append(text)

    if current_section["paragraphs"] or current_section["lists"]:
        sections.append(current_section)

    for idx, table in enumerate(doc.tables):
        rows = []
        for row in table.rows:
            cells = [c.text.strip().replace("\n", " ") for c in row.cells]
            if any(cells):
                rows.append(cells)
        if rows:
            tables_out.append({"tableIndex": idx + 1, "headers": rows[0], "rows": rows[1:51], "rowCount": max(0, len(rows) - 1)})
            full_text_parts.append(f"\n[Table {idx + 1}: " + " | ".join(rows[0]) + "]")
            for r in rows[1:20]:
                full_text_parts.append(" | ".join(r))

    is_sop_like = any(
        kw in " ".join(full_text_parts).lower()
        for kw in ["standard operating procedure", "sop-", "prerequisites", "step 1", "checklist", "rollback", "procedure"]
    )

    return {
        "fileType": "docx",
        "metadata": {
            "title": doc.core_properties.title or file_path.stem,
            "author": doc.core_properties.author or "",
            "isSopDetected": is_sop_like,
        },
        "sections": sections,
        "headings": headings,
        "tables": tables_out,
        "summaryStats": {
            "sections": len(sections),
            "headings": len(headings),
            "tables": len(tables_out),
            "wordCount": len(" ".join(full_text_parts).split()),
        },
        "recommendations": [
            "SOP instructional training video" if is_sop_like else "Structured presentation video",
            "Animated checklist & process flow" if is_sop_like else "Key findings summary",
        ],
        "fullText": "\n".join(full_text_parts)[:60000],
    }


def extract_xlsx(file_path: Path) -> dict[str, Any]:
    wb = openpyxl.load_workbook(str(file_path), data_only=True)
    worksheets = []
    chart_recommendations = []
    full_text_parts = []
    total_rows = 0

    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        raw_rows = list(ws.iter_rows(values_only=True))
        non_empty = [
            [_safe_str(v) for v in row]
            for row in raw_rows
            if row and any(_safe_str(v) for v in row)
        ]
        if not non_empty:
            continue

        headers = non_empty[0]
        records = non_empty[1:]
        total_rows += len(records)

        # Build pandas df for numeric stats
        try:
            df = pd.read_excel(str(file_path), sheet_name=sheet_name)
            numeric_cols = df.select_dtypes(include="number").columns.tolist()
            metrics: dict[str, Any] = {}
            for col in numeric_cols[:10]:
                series = df[col].dropna()
                if len(series) > 0:
                    metrics[str(col)] = {
                        "count": int(series.count()),
                        "sum": round(float(series.sum()), 2),
                        "mean": round(float(series.mean()), 2),
                        "min": round(float(series.min()), 2),
                        "max": round(float(series.max()), 2),
                    }
            if numeric_cols:
                chart_recommendations.append({
                    "sheet": sheet_name,
                    "chartType": "bar" if len(records) <= 12 else "line",
                    "metrics": numeric_cols[:3],
                    "reason": f"Visualize {', '.join(str(c) for c in numeric_cols[:3])} across {len(records)} rows.",
                })
            else:
                chart_recommendations.append({
                    "sheet": sheet_name,
                    "chartType": "process" if any(k in sheet_name.lower() for k in ["workflow", "process", "step", "stage"]) else "cards",
                    "metrics": headers[:3],
                    "reason": f"Present structured items from '{sheet_name}' ({len(records)} rows).",
                })
        except Exception:
            metrics = {}

        structured_records = []
        for row in records[:100]:
            rec = {}
            for i, h in enumerate(headers):
                key = h or f"Column_{i+1}"
                rec[key] = row[i] if i < len(row) else ""
            structured_records.append(rec)

        worksheets.append({
            "sheetName": sheet_name,
            "headers": headers,
            "rowCount": len(records),
            "sampleRecords": structured_records[:50],
            "metrics": metrics,
        })

        full_text_parts.append(f"=== Worksheet: {sheet_name} ({len(records)} rows) ===")
        full_text_parts.append("Columns: " + " | ".join(headers))
        for rec in structured_records[:60]:
            full_text_parts.append(" | ".join(f"{k}: {v}" for k, v in rec.items() if v))

    wb.close()
    return {
        "fileType": "xlsx",
        "metadata": {
            "title": file_path.stem,
            "sheetNames": [w["sheetName"] for w in worksheets],
            "sheetCount": len(worksheets),
        },
        "worksheets": worksheets,
        "sections": [
            {"title": w["sheetName"], "headers": w["headers"], "rowCount": w["rowCount"], "records": w["sampleRecords"][:20]}
            for w in worksheets
        ],
        "chartRecommendations": chart_recommendations,
        "summaryStats": {
            "worksheets": len(worksheets),
            "totalRows": total_rows,
            "wordCount": len(" ".join(full_text_parts).split()),
        },
        "recommendations": [
            "Corporate overview presentation" if len(worksheets) >= 3 else "Data explanation video",
            "Animated slide deck with structured key pillars and workflow timeline",
        ],
        "fullText": "\n".join(full_text_parts)[:60000],
    }


def extract_csv(file_path: Path) -> dict[str, Any]:
    df = pd.read_csv(str(file_path))
    headers = [str(c) for c in df.columns.tolist()]
    numeric_cols = df.select_dtypes(include="number").columns.tolist()
    metrics = {}
    for col in numeric_cols[:10]:
        series = df[col].dropna()
        if len(series) > 0:
            metrics[str(col)] = {
                "count": int(series.count()),
                "sum": round(float(series.sum()), 2),
                "mean": round(float(series.mean()), 2),
                "min": round(float(series.min()), 2),
                "max": round(float(series.max()), 2),
            }

    records = df.head(50).fillna("").to_dict(orient="records")
    full_text_parts = [
        f"CSV Dataset: {file_path.name} ({len(df)} rows, {len(headers)} columns)",
        "Columns: " + " | ".join(headers),
    ]
    for r in records[:40]:
        full_text_parts.append(" | ".join(f"{k}: {v}" for k, v in r.items() if str(v)))

    return {
        "fileType": "csv",
        "metadata": {"title": file_path.stem, "rowCount": len(df), "columnCount": len(headers)},
        "worksheets": [{"sheetName": file_path.stem, "headers": headers, "rowCount": len(df), "sampleRecords": records, "metrics": metrics}],
        "sections": [{"title": file_path.stem, "headers": headers, "rowCount": len(df), "records": records[:20]}],
        "chartRecommendations": [
            {
                "sheet": file_path.stem,
                "chartType": "bar" if numeric_cols else "table",
                "metrics": [str(c) for c in numeric_cols[:3]] or headers[:3],
                "reason": "Highlight key dataset trends directly from CSV records.",
            }
        ],
        "summaryStats": {"rows": len(df), "columns": len(headers), "numericColumns": len(numeric_cols)},
        "recommendations": ["Data explanation video", "Executive KPI summary"],
        "fullText": "\n".join(full_text_parts)[:60000],
    }


def extract_pptx(file_path: Path) -> dict[str, Any]:
    prs = Presentation(str(file_path))
    slides = []
    full_text_parts = []
    for idx, slide in enumerate(prs.slides):
        slide_num = idx + 1
        title = ""
        content = []
        for shape in slide.shapes:
            if shape.has_text_frame:
                txt = shape.text_frame.text.strip()
                if not txt:
                    continue
                if shape == slide.shapes.title or (not title and len(txt) < 120):
                    title = txt
                else:
                    content.append(txt)
            elif shape.has_table:
                tbl = [[c.text.strip() for c in r.cells] for r in shape.table.rows]
                content.append("Table: " + "; ".join(" | ".join(r) for r in tbl[:8]))
        notes = ""
        if slide.has_notes_slide and slide.notes_slide.notes_text_frame:
            notes = slide.notes_slide.notes_text_frame.text.strip()

        slides.append({
            "slideNumber": slide_num,
            "title": title or f"Slide {slide_num}",
            "content": content,
            "speakerNotes": notes,
        })
        full_text_parts.append(f"--- Slide {slide_num}: {title or 'Untitled'} ---")
        full_text_parts.extend(content)
        if notes:
            full_text_parts.append(f"[Speaker Notes]: {notes}")

    return {
        "fileType": "pptx",
        "metadata": {"title": file_path.stem, "slideCount": len(slides)},
        "sections": slides,
        "summaryStats": {"slides": len(slides), "wordCount": len(" ".join(full_text_parts).split())},
        "recommendations": ["Narrated presentation video", "Corporate briefing video"],
        "fullText": "\n".join(full_text_parts)[:60000],
    }


def extract_text(file_path: Path) -> dict[str, Any]:
    text = file_path.read_text(encoding="utf-8", errors="replace").strip()
    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
    return {
        "fileType": "txt",
        "metadata": {"title": file_path.stem, "paragraphCount": len(paragraphs)},
        "sections": [{"title": f"Section {i+1}", "text": p} for i, p in enumerate(paragraphs[:40])],
        "summaryStats": {"paragraphs": len(paragraphs), "wordCount": len(text.split())},
        "recommendations": ["AI explainer video", "Presentation summary"],
        "fullText": text[:60000],
    }


def extract_document(file_path: str | Path) -> dict[str, Any]:
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"File not found: {path.name}")
    ext = path.suffix.lower()
    if ext == ".pdf":
        return extract_pdf(path)
    if ext == ".docx":
        return extract_docx(path)
    if ext in (".xlsx", ".xls"):
        return extract_xlsx(path)
    if ext == ".csv":
        return extract_csv(path)
    if ext == ".pptx":
        return extract_pptx(path)
    if ext in (".txt", ".md"):
        return extract_text(path)
    raise ValueError(f"Unsupported document format: {ext}")
