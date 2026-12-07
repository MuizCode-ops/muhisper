import os
import re
import io
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

from reportlab.lib.pagesizes import letter, A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable
from typing import Dict, Any, Optional


def set_cell_background(cell, fill_hex):
    """Sets background color of a Word table cell."""
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), fill_hex)
    tcPr.append(shd)


class DocumentExporter:
    def __init__(self):
        pass

    def export_docx(self, title: str, markdown_content: str, transcript: str = "", filename: Optional[str] = None) -> bytes:
        """
        Converts Markdown content + Transcript into a styled Microsoft Word (.docx) document.
        """
        doc = Document()

        # Page setup: Normal 1-inch margins
        for section in doc.sections:
            section.top_margin = Inches(1.0)
            section.bottom_margin = Inches(1.0)
            section.left_margin = Inches(1.0)
            section.right_margin = Inches(1.0)

        # Style normal text
        style = doc.styles['Normal']
        font = style.font
        font.name = 'Calibri'
        font.size = Pt(11)
        font.color.rgb = RGBColor(0x22, 0x22, 0x22)

        # Main Title
        title_para = doc.add_paragraph()
        title_run = title_para.add_run(title or "Dokumen Taklimat & Minit")
        title_run.font.size = Pt(22)
        title_run.font.bold = True
        title_run.font.color.rgb = RGBColor(0x0F, 0x29, 0x4A) # Deep Navy
        title_para.paragraph_format.space_after = Pt(6)

        # Subtitle / Metadata
        sub_para = doc.add_paragraph()
        sub_run = sub_para.add_run("Dijana dengan Mesolitica Malaysian Whisper AI & Smart Document Engine")
        sub_run.font.size = Pt(9.5)
        sub_run.font.italic = True
        sub_run.font.color.rgb = RGBColor(0x66, 0x66, 0x66)
        sub_para.paragraph_format.space_after = Pt(18)

        # Process Markdown lines
        lines = markdown_content.splitlines()
        in_table = False
        table_rows = []

        def flush_table():
            nonlocal in_table, table_rows
            if not table_rows:
                in_table = False
                return

            num_cols = max(len(r) for r in table_rows)
            table = doc.add_table(rows=len(table_rows), cols=num_cols)
            table.alignment = WD_TABLE_ALIGNMENT.CENTER
            table.autofit = True

            for r_idx, row_data in enumerate(table_rows):
                is_header = (r_idx == 0)
                for c_idx, cell_text in enumerate(row_data):
                    if c_idx < num_cols:
                        cell = table.cell(r_idx, c_idx)
                        cell.text = cell_text.strip()
                        p = cell.paragraphs[0]
                        p.paragraph_format.space_before = Pt(3)
                        p.paragraph_format.space_after = Pt(3)
                        if is_header:
                            set_cell_background(cell, "0F294A")
                            for r in p.runs:
                                r.font.bold = True
                                r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
                        else:
                            if r_idx % 2 == 1:
                                set_cell_background(cell, "F4F6F9")

            doc.add_paragraph().paragraph_format.space_after = Pt(8)
            table_rows = []
            in_table = False

        for line in lines:
            line_str = line.strip()

            # Table row detection
            if line_str.startswith("|") and line_str.endswith("|"):
                # Check if it's separator row |---|---|
                if re.match(r'^\|[\s\-:]+(\|[\s\-:]+)+\|$', line_str):
                    continue
                cells = [c.strip() for c in line_str.strip("|").split("|")]
                table_rows.append(cells)
                in_table = True
                continue
            else:
                if in_table:
                    flush_table()

            if not line_str:
                continue

            # Heading 1
            if line_str.startswith("# "):
                h = doc.add_heading(line_str[2:].strip(), level=1)
                h.paragraph_format.space_before = Pt(16)
                h.paragraph_format.space_after = Pt(6)
                for r in h.runs:
                    r.font.size = Pt(16)
                    r.font.color.rgb = RGBColor(0x0F, 0x29, 0x4A)

            # Heading 2
            elif line_str.startswith("## "):
                h = doc.add_heading(line_str[3:].strip(), level=2)
                h.paragraph_format.space_before = Pt(14)
                h.paragraph_format.space_after = Pt(4)
                for r in h.runs:
                    r.font.size = Pt(13)
                    r.font.color.rgb = RGBColor(0x1E, 0x40, 0xAF)

            # Heading 3
            elif line_str.startswith("### "):
                h = doc.add_heading(line_str[4:].strip(), level=3)
                h.paragraph_format.space_before = Pt(10)
                h.paragraph_format.space_after = Pt(2)
                for r in h.runs:
                    r.font.size = Pt(11.5)
                    r.font.color.rgb = RGBColor(0x37, 0x41, 0x51)

            # Bullet points
            elif line_str.startswith("- ") or line_str.startswith("* "):
                p = doc.add_paragraph(style='List Bullet')
                text = line_str[2:].strip()
                # Simple bold parsing **word**
                parts = re.split(r'(\*\*.*?\*\*)', text)
                for part in parts:
                    if part.startswith("**") and part.endswith("**"):
                        r = p.add_run(part[2:-2])
                        r.bold = True
                    else:
                        p.add_run(part)
                p.paragraph_format.space_after = Pt(3)

            # Blockquotes / Callout
            elif line_str.startswith("> "):
                p = doc.add_paragraph()
                p.paragraph_format.left_indent = Inches(0.4)
                p.paragraph_format.space_before = Pt(4)
                p.paragraph_format.space_after = Pt(4)
                r = p.add_run(line_str[2:].strip())
                r.italic = True
                r.font.color.rgb = RGBColor(0x4B, 0x55, 0x63)

            # Normal paragraphs
            else:
                p = doc.add_paragraph()
                parts = re.split(r'(\*\*.*?\*\*)', line_str)
                for part in parts:
                    if part.startswith("**") and part.endswith("**"):
                        r = p.add_run(part[2:-2])
                        r.bold = True
                    else:
                        p.add_run(part)
                p.paragraph_format.space_after = Pt(6)

        if in_table:
            flush_table()

        # Append Full Transcript Section
        if transcript and transcript.strip():
            doc.add_page_break()
            trans_h = doc.add_heading("Lampiran: Transkripsi Penuh (Verbatim)", level=1)
            trans_h.paragraph_format.space_before = Pt(18)
            for r in trans_h.runs:
                r.font.size = Pt(15)
                r.font.color.rgb = RGBColor(0x0F, 0x29, 0x4A)

            p_trans = doc.add_paragraph()
            p_trans.paragraph_format.line_spacing = 1.15
            p_trans.paragraph_format.space_after = Pt(8)
            r_t = p_trans.add_run(transcript.strip())
            r_t.font.name = 'Consolas'
            r_t.font.size = Pt(10)
            r_t.font.color.rgb = RGBColor(0x33, 0x33, 0x33)

        buf = io.BytesIO()
        doc.save(buf)
        buf.seek(0)
        return buf.getvalue()

    def export_pdf(self, title: str, markdown_content: str, transcript: str = "") -> bytes:
        """
        Converts Markdown content + Transcript into a styled PDF document using ReportLab.
        """
        buf = io.BytesIO()
        doc = SimpleDocTemplate(
            buf,
            pagesize=A4,
            rightMargin=54,
            leftMargin=54,
            topMargin=54,
            bottomMargin=54
        )

        styles = getSampleStyleSheet()

        title_style = ParagraphStyle(
            'DocTitle',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=18,
            leading=22,
            textColor=colors.HexColor('#0F294A'),
            spaceAfter=6
        )

        sub_style = ParagraphStyle(
            'DocSubtitle',
            parent=styles['Normal'],
            fontName='Helvetica-Oblique',
            fontSize=9,
            leading=12,
            textColor=colors.HexColor('#6B7280'),
            spaceAfter=14
        )

        h1_style = ParagraphStyle(
            'Heading1Custom',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=13,
            leading=17,
            textColor=colors.HexColor('#0F294A'),
            spaceBefore=14,
            spaceAfter=6
        )

        h2_style = ParagraphStyle(
            'Heading2Custom',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=11,
            leading=15,
            textColor=colors.HexColor('#1E40AF'),
            spaceBefore=10,
            spaceAfter=4
        )

        body_style = ParagraphStyle(
            'BodyCustom',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=10,
            leading=14,
            textColor=colors.HexColor('#1F2937'),
            spaceAfter=6
        )

        bullet_style = ParagraphStyle(
            'BulletCustom',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=10,
            leading=14,
            textColor=colors.HexColor('#1F2937'),
            leftIndent=15,
            firstLineIndent=-10,
            spaceAfter=3
        )

        code_style = ParagraphStyle(
            'CodeCustom',
            parent=styles['Normal'],
            fontName='Courier',
            fontSize=8.5,
            leading=12,
            textColor=colors.HexColor('#374151')
        )

        story = []
        clean_title = re.sub(r'^[#\s]+', '', title or "Dokumen Taklimat").strip()
        story.append(Paragraph(clean_title, title_style))
        story.append(Paragraph("Dijana dengan Mesolitica Malaysian Whisper STT & Document AI Engine", sub_style))
        story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor('#E5E7EB'), spaceBefore=2, spaceAfter=12))

        lines = markdown_content.splitlines()
        for line in lines:
            line_str = line.strip()
            if not line_str:
                story.append(Spacer(1, 4))
                continue

            # Escape XML entities for ReportLab Paragraph
            def escape_p(t):
                t = t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                # Convert **bold** to <b>bold</b>
                t = re.sub(r'\*\*(.*?)\*\*', r'<b>\1</b>', t)
                # Convert *italic* to <i>italic</i>
                t = re.sub(r'\*(.*?)\*', r'<i>\1</i>', t)
                return t

            if line_str.startswith("# "):
                text = escape_p(line_str[2:].strip())
                story.append(Paragraph(text, h1_style))
            elif line_str.startswith("## "):
                text = escape_p(line_str[3:].strip())
                story.append(Paragraph(text, h2_style))
            elif line_str.startswith("### "):
                text = escape_p(line_str[4:].strip())
                story.append(Paragraph(f"<b>{text}</b>", body_style))
            elif line_str.startswith("- ") or line_str.startswith("* "):
                text = escape_p(line_str[2:].strip())
                story.append(Paragraph(f"&bull; {text}", bullet_style))
            elif line_str.startswith("> "):
                text = escape_p(line_str[2:].strip())
                story.append(Paragraph(f"<i>&ldquo;{text}&rdquo;</i>", bullet_style))
            elif line_str.startswith("|") and line_str.endswith("|"):
                # Render table line as clean text
                if not re.match(r'^\|[\s\-:]+(\|[\s\-:]+)+\|$', line_str):
                    parts = [c.strip() for c in line_str.strip("|").split("|")]
                    row_txt = "  |  ".join(parts)
                    story.append(Paragraph(f"<code>{escape_p(row_txt)}</code>", code_style))
            else:
                story.append(Paragraph(escape_p(line_str), body_style))

        # Appendix transcript
        if transcript and transcript.strip():
            story.append(Spacer(1, 14))
            story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor('#CBD5E1'), spaceBefore=8, spaceAfter=10))
            story.append(Paragraph("Lampiran: Transkripsi Penuh", h1_style))
            # Split transcript into chunks of sentences
            t_sents = [s.strip() for s in re.split(r'(?<=[.!?])\s+', transcript) if s.strip()]
            for s in t_sents:
                s_esc = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                story.append(Paragraph(s_esc, code_style))
                story.append(Spacer(1, 2))

        doc.build(story)
        buf.seek(0)
        return buf.getvalue()

    def export_markdown(self, title: str, markdown_content: str, transcript: str = "") -> str:
        """Exports unified Markdown content."""
        out = [f"# {title}\n", markdown_content.strip()]
        if transcript and transcript.strip():
            out.append("\n\n---\n\n## 📝 Transkripsi Penuh (Verbatim Audio Transcript)\n")
            out.append(transcript.strip())
        return "\n\n".join(out)

    def export_text(self, title: str, markdown_content: str, transcript: str = "") -> str:
        """Exports plain text version with Markdown syntax stripped."""
        # Strip Markdown symbols
        clean_content = re.sub(r'#+\s*', '', markdown_content)
        clean_content = re.sub(r'\*\*(.*?)\*\*', r'\1', clean_content)
        clean_content = re.sub(r'\*(.*?)\*', r'\1', clean_content)
        clean_content = re.sub(r'>\s*', '  ', clean_content)

        out = [
            f"=== {title.upper()} ===",
            "=" * 50,
            clean_content.strip()
        ]
        if transcript and transcript.strip():
            out.append("\n" + "=" * 50)
            out.append("=== TRANSKRIPSI PENUH ===")
            out.append("=" * 50)
            out.append(transcript.strip())
        return "\n\n".join(out)

