"""Regenerate the five PDFs with Python 3 and reportlab."""
import json
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit

root = Path(__file__).resolve().parent
source = (root / "studies.js").read_text()
studies, _ = json.JSONDecoder().raw_decode(source.split("const studies = ")[1])


def brief(s):
    page = Canvas(str(root / (s["id"] + ".pdf")), pagesize=(612, 842), invariant=True)
    page.setTitle(s["title"])
    page.setAuthor("Independent Research")
    page.setCreator("Engineering Case Studies")
    page.setSubject("Independent research with synthetic data")
    ink, copper = "#211f1c", "#875122"

    def write(y, text, font="Helvetica", size=11, color=ink):
        page.setFont(font, size)
        page.setFillColor(color)
        for line in simpleSplit(text, font, size, 524):
            page.drawString(44, y, line)
            y -= size + 3
        return y

    page.setFillColor(ink)
    page.rect(0, 732, 612, 110, fill=1, stroke=0)
    write(810, s["domain"].upper() + "   /   INDEPENDENT RESEARCH", "Courier-Bold", 10, "#eec08b")
    write(776, s["title"], "Helvetica-Bold", 20, "#ffffff")
    y = write(706, s["problem"])
    write(y - 10, "PROPOSED ARCHITECTURE   /   UNBUILT", "Courier-Bold", 10, copper)
    for i, name in enumerate(s["flow"]):
        x = 44 + 135 * i
        page.setFillColor("#f6eee5")
        page.rect(x, y - 52, 119, 30, stroke=0, fill=1)
        page.setFillColor(ink)
        page.setFont("Helvetica-Bold", 9)
        page.drawCentredString(x + 59, y - 40, name)
        if i < 3:
            page.drawString(x + 123, y - 40, ">")
    y -= 76
    for key, label in [
        ("question", "Question and hypothesis"), ("design", "Design alternatives"),
        ("method", "Python prototype"), ("result", "Observed on synthetic data"),
        ("scale", "Scale and recovery"), ("next", "What I would test next")
    ]:
        y = write(y, label, "Helvetica-Bold", 12, copper)
        y = write(y - 2, s[key]) - 12
    assert y > 60, (s["id"], y)
    page.setStrokeColor("#d6c9bc")
    page.line(44, 70, 568, 70)
    write(50, "Independent Research    /    Engineering Case Studies", "Helvetica-Bold", 10)
    write(32, "python3 experiments.py Experiments.test_" + s["id"], "Courier", 10, copper)
    page.save()


for study in studies:
    brief(study)
