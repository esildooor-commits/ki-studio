"""Kleine Helfer für Office-Dateien in KI-Studio."""
import os


def pdf(quer=False, rand=15):
    """Neues PDF (fpdf2, A4) mit einer Schrift, die alle deutschen Zeichen und € kann. Erste Seite ist angelegt."""
    from fpdf import FPDF
    d = FPDF(orientation='L' if quer else 'P', format='A4')
    d.add_font('Sans', '', '/schrift/DejaVuSans.ttf')
    d.add_font('Sans', 'B', '/schrift/DejaVuSans-Bold.ttf')
    d.set_margin(rand)
    d.set_auto_page_break(True, rand)
    d.set_font('Sans', size=11)
    d.add_page()
    return d


def excel(pfad, blaetter):
    """Schreibt eine sauber formatierte Excel-Datei. blaetter = {'Blattname': [[Kopf1, Kopf2], [Wert, Wert], ...]}"""
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter
    wb = Workbook()
    wb.remove(wb.active)
    linie = Side(style='thin', color='BFC5CC')
    for name, zeilen in blaetter.items():
        ws = wb.create_sheet(''.join('_' if c in '[]:*?/\\' else c for c in str(name))[:31])
        zeilen = [list(z) for z in zeilen]
        for z in zeilen:
            ws.append(z)
        breite = max((len(z) for z in zeilen), default=0)
        for r, z in enumerate(ws.iter_rows(min_row=1, max_row=len(zeilen), max_col=breite), 1) if breite else []:
            for c in z:
                c.border = Border(linie, linie, linie, linie)
                c.alignment = Alignment(wrap_text=True, vertical='center' if r == 1 else 'top')
                if r == 1:
                    c.font = Font(name='Calibri', size=11, bold=True, color='FFFFFF')
                    c.fill = PatternFill('solid', fgColor='1F5C4A')
                elif hasattr(c.value, 'year'):
                    c.number_format = 'DD.MM.YYYY HH:MM' if getattr(c.value, 'hour', 0) else 'DD.MM.YYYY'
        for i in range(breite):
            n = max((len(t) for z in zeilen if i < len(z) and z[i] is not None for t in str(z[i]).split('\n')), default=8)
            ws.column_dimensions[get_column_letter(i + 1)].width = min(50, max(9, n + 3))
        if len(zeilen) > 1:
            ws.freeze_panes = 'A2'
            ws.auto_filter.ref = ws.dimensions
        ws.page_setup.orientation = 'landscape' if breite > 5 else 'portrait'
        ws.page_setup.paperSize = 9
        ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
        ws.sheet_properties.pageSetUpPr.fitToPage = True
        ws.print_title_rows = '1:1'
    wb.save(pfad)
    return pfad


def lesen(pfad):
    """Liest Excel, Word, PowerPoint, PDF oder Text und gibt den Inhalt als Text zurück."""
    e = os.path.splitext(pfad)[1].lower()
    if e in ('.xlsx', '.xlsm'):
        return _excel(pfad)
    if e == '.docx':
        return _word(pfad)
    if e == '.pptx':
        return _pptx(pfad)
    if e == '.pdf':
        from pypdf import PdfReader
        r = PdfReader(pfad)
        return '\n'.join(f'--- Seite {i} ---\n{s.extract_text()}' for i, s in enumerate(r.pages, 1))
    if e in ('.xls', '.doc', '.ppt'):
        raise ValueError(f'Das alte Format {e} geht nicht. Bitte in Office als {e}x speichern.')
    b = open(pfad, 'rb').read()
    if b'\0' in b[:4000]:
        raise ValueError('Diese Datei enthält keinen lesbaren Text.')
    try:
        return b.decode('utf-8-sig')
    except UnicodeDecodeError:
        return b.decode('cp1252', 'replace')


def _zelle(v):
    if v is None:
        return ''
    if hasattr(v, 'strftime'):
        return v.strftime('%d.%m.%Y %H:%M' if getattr(v, 'hour', 0) or not hasattr(v, 'year') else '%d.%m.%Y') if hasattr(v, 'year') else str(v)
    return str(v).replace('\n', ' / ')


def _excel(pfad):
    from openpyxl import load_workbook
    from openpyxl.utils import get_column_letter
    a, b = load_workbook(pfad), load_workbook(pfad, data_only=True)
    out = []
    for ws in a.worksheets:
        out.append(f"## Blatt '{ws.title}' ({ws.dimensions})")
        w2 = b[ws.title]
        out.append('Spalten: ' + ' | '.join(get_column_letter(i) for i in range(1, ws.max_column + 1)))
        for z in ws.iter_rows():
            t = []
            for c in z:
                v = c.value
                if isinstance(v, str) and v.startswith('='):
                    e = w2[c.coordinate].value
                    t.append(v if e is None else f'{_zelle(e)} [{v}]')
                else:
                    t.append(_zelle(v))
            while t and not t[-1]:
                t.pop()
            if t:
                out.append(f'{z[0].row}: ' + ' | '.join(t))
    return '\n'.join(out)


def _word(pfad):
    from docx import Document
    from docx.table import Table
    out = []
    for x in Document(pfad).iter_inner_content():
        if isinstance(x, Table):
            out += [' | '.join(c.text.replace('\n', ' / ') for c in z.cells) for z in x.rows]
        elif x.text.strip():
            s = (x.style.name if x.style is not None else '') or ''
            out.append(('# ' if s.startswith(('Heading', 'Title')) else '- ' if s.startswith('List') else '') + x.text)
    return '\n'.join(out)


def _pptx(pfad):
    from pptx import Presentation
    out = []
    for i, f in enumerate(Presentation(pfad).slides, 1):
        out.append(f'--- Folie {i} ---')
        for s in f.shapes:
            if s.has_text_frame and s.text_frame.text.strip():
                out.append(s.text_frame.text)
            elif getattr(s, 'has_table', False) and s.has_table:
                out += [' | '.join(c.text for c in z.cells) for z in s.table.rows]
        if f.has_notes_slide and f.notes_slide.notes_text_frame.text.strip():
            out.append('Notizen: ' + f.notes_slide.notes_text_frame.text)
    return '\n'.join(out)
