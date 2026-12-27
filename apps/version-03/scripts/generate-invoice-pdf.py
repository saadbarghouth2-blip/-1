"""Generate a polished Arabic Riq order invoice PDF.

Usage:
  python scripts/generate-invoice-pdf.py
  python scripts/generate-invoice-pdf.py --data path/to/invoice.json --output output/pdf/invoice.pdf

The generated sample is intentionally marked as a preview. Production tax invoices
must receive the verified seller identity, VAT treatment, and legal sequence.
"""

from __future__ import annotations

import argparse
import io
import json
from pathlib import Path

import arabic_reshaper
import qrcode
from bidi.algorithm import get_display
from reportlab.graphics.barcode import code128
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT = ROOT / "output" / "pdf" / "riq-invoice-preview.pdf"
LOGO = ROOT / "public" / "WhatsApp Image 2026-11-06 at 4.11.00 PM.jpeg"
REGULAR_FONT = Path(r"C:\Windows\Fonts\arial.ttf")
BOLD_FONT = Path(r"C:\Windows\Fonts\arialbd.ttf")

BLUE = colors.HexColor("#0B4F78")
DEEP_BLUE = colors.HexColor("#153B66")
PALE_BLUE = colors.HexColor("#EFF8FC")
GREEN = colors.HexColor("#18864B")
MUTED = colors.HexColor("#607286")
LINE = colors.HexColor("#D8E4EC")


def rtl(value: object) -> str:
    return get_display(arabic_reshaper.reshape(str(value)))


def money(value: float) -> str:
    return f"{value:,.2f} SAR"


def sample_data() -> dict:
    return {
        "preview": False,
        "status": "PAID",
        "invoice_number": "RIQ-2026-000001",
        "order_number": "RIQ-ORDER-1001",
        "issued_at": "9 November 2026 | 06:34 PM",
        "seller_name": "شركة إشراق الوادي للتجارة (شركة شخص واحد)",
        "seller_trade_name": "متجر ريق لتوصيل المياه",
        "seller_vat_number": "312711661800003",
        "seller_cr_number": "1010826701",
        "seller_unified_number": "7030837798",
        "seller_address": "الرياض، هارون الرشيد، 14264، المملكة العربية السعودية",
        "website": "https://xn--wgb8axa.com",
        "customer_name": "محمد أحمد",
        "customer_phone": "+966 50 000 0000",
        "customer_address": "حي الربيع، الرياض، المملكة العربية السعودية",
        "payment_method": "بطاقة بنكية",
        "delivery_window": "خلال 24 إلى 48 ساعة",
        "items": [
            {
                "name": "عرض مياه - 15 كرتون",
                "details": "العبوة المختارة حسب تفاصيل الطلب",
                "quantity": 1,
                "unit_price": 199.0,
                "line_total": 199.0,
            }
        ],
        "subtotal": 199.0,
        "delivery_fee": 0.0,
        "discount": 0.0,
        "total": 199.0,
        "prices_include_vat": True,
        "vat_rate": 0.15,
    }


def load_data(path: Path | None) -> dict:
    data = sample_data()
    if path:
        supplied = json.loads(path.read_text(encoding="utf-8"))
        data.update(supplied)
    return data


def draw_label(c: canvas.Canvas, label: str, value: str, x: float, y: float, width: float) -> None:
    c.setFillColor(MUTED)
    c.setFont("RiqArabic", 8.5)
    c.drawRightString(x + width, y, rtl(label))
    c.setFillColor(DEEP_BLUE)
    c.setFont("RiqArabicBold", 10)
    c.drawRightString(x + width, y - 15, rtl(value))


def create_pdf(data: dict, output: Path) -> None:
    output.parent.mkdir(parents=True, exist_ok=True)
    pdfmetrics.registerFont(TTFont("RiqArabic", str(REGULAR_FONT)))
    pdfmetrics.registerFont(TTFont("RiqArabicBold", str(BOLD_FONT)))

    width, height = A4
    c = canvas.Canvas(str(output), pagesize=A4)
    c.setTitle(f"Riq Invoice {data['invoice_number']}")
    c.setAuthor("Riq Store")

    c.setFillColor(colors.HexColor("#F7FAFC"))
    c.rect(0, 0, width, height, fill=1, stroke=0)

    # Branded header: the dark logo blends naturally into the navy panel.
    c.setFillColor(DEEP_BLUE)
    c.rect(0, height - 180, width, 180, fill=1, stroke=0)
    c.setFillColor(BLUE)
    c.circle(width - 20, height - 20, 105, fill=1, stroke=0)
    c.setFillColor(colors.HexColor("#2D769A"))
    c.circle(width - 5, height - 8, 58, fill=1, stroke=0)

    if LOGO.exists():
        c.drawImage(str(LOGO), width - 108, height - 108, 64, 64, preserveAspectRatio=True, mask="auto")
        c.setStrokeColor(colors.HexColor("#7BC4E2"))
        c.setLineWidth(1.2)
        c.roundRect(width - 110, height - 110, 68, 68, 11, fill=0, stroke=1)

    c.setFillColor(colors.white)
    c.setFont("RiqArabicBold", 20)
    c.drawRightString(width - 128, height - 65, rtl(data.get("seller_trade_name", data["seller_name"])))
    c.setFont("RiqArabic", 9)
    c.setFillColor(colors.HexColor("#D7EAF4"))
    domain_x = width - 128
    c.setFont("Helvetica", 9)
    c.drawRightString(domain_x, height - 85, ".com")
    domain_suffix_width = c.stringWidth(".com", "Helvetica", 9)
    c.setFont("RiqArabic", 9)
    c.drawRightString(domain_x - domain_suffix_width, height - 85, rtl("ريق"))

    c.setFillColor(colors.white)
    c.setFont("RiqArabicBold", 16)
    c.drawString(42, height - 54, rtl("فاتورة طلب"))
    c.setFont("Helvetica-Bold", 9)
    c.drawString(42, height - 75, f"Invoice: {data['invoice_number']}")
    c.setFont("Helvetica", 8.3)
    c.setFillColor(colors.HexColor("#D7EAF4"))
    c.drawString(42, height - 91, f"Order: {data['order_number']}")
    c.drawString(42, height - 106, data["issued_at"])

    badge_color = GREEN if str(data["status"]).upper() == "PAID" else colors.HexColor("#B45309")
    c.setFillColor(badge_color)
    c.roundRect(42, height - 151, 82, 29, 9, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 11)
    c.drawCentredString(83, height - 141, str(data["status"]).upper())

    barcode = code128.Code128(str(data["invoice_number"]), barHeight=24, barWidth=0.55)
    barcode.drawOn(c, 143, height - 153)

    top = height - 203
    c.setFillColor(colors.white)
    c.roundRect(42, top - 94, width - 84, 94, 12, fill=1, stroke=0)
    c.setStrokeColor(LINE)
    c.roundRect(42, top - 94, width - 84, 94, 12, fill=0, stroke=1)
    draw_label(c, "بيانات العميل", data["customer_name"], width / 2 + 5, top - 21, width / 2 - 63)
    draw_label(c, "رقم الجوال", data["customer_phone"], width / 2 + 5, top - 59, width / 2 - 63)
    draw_label(c, "طريقة الدفع", data["payment_method"], 54, top - 21, width / 2 - 66)
    draw_label(c, "موعد التوصيل", data["delivery_window"], 54, top - 59, width / 2 - 66)

    y = top - 117
    c.setFillColor(DEEP_BLUE)
    c.setFont("RiqArabicBold", 11)
    c.drawRightString(width - 42, y, rtl("عنوان التوصيل"))
    c.setFillColor(MUTED)
    c.setFont("RiqArabic", 9)
    c.drawRightString(width - 42, y - 18, rtl(data["customer_address"]))

    table_top = y - 48
    col_x = [42, 325, 395, 472, width - 42]
    c.setFillColor(BLUE)
    c.roundRect(42, table_top - 25, width - 84, 25, 6, fill=1, stroke=0)
    headers = ["المنتج", "الكمية", "سعر الوحدة", "الإجمالي"]
    c.setFillColor(colors.white)
    c.setFont("RiqArabicBold", 8.5)
    for index, header in enumerate(headers):
        c.drawCentredString((col_x[index] + col_x[index + 1]) / 2, table_top - 17, rtl(header))

    row_y = table_top - 25
    items = data.get("items", [])[:6]
    for item in items:
        row_height = 47
        c.setFillColor(colors.white)
        c.rect(42, row_y - row_height, width - 84, row_height, fill=1, stroke=0)
        c.setStrokeColor(LINE)
        c.line(42, row_y - row_height, width - 42, row_y - row_height)
        c.setFillColor(DEEP_BLUE)
        c.setFont("RiqArabicBold", 9)
        c.drawRightString(315, row_y - 17, rtl(item["name"]))
        c.setFillColor(MUTED)
        c.setFont("RiqArabic", 7.5)
        c.drawRightString(315, row_y - 33, rtl(item.get("details", "")))
        c.setFillColor(DEEP_BLUE)
        c.setFont("Helvetica", 9)
        c.drawCentredString((325 + 395) / 2, row_y - 25, str(item["quantity"]))
        c.drawCentredString((395 + 472) / 2, row_y - 25, money(float(item["unit_price"])))
        c.drawCentredString((472 + width - 42) / 2, row_y - 25, money(float(item["line_total"])))
        row_y -= row_height

    summary_y = row_y - 28
    total = float(data["total"])
    vat_rate = float(data.get("vat_rate", 0.15))
    vat = total * vat_rate / (1 + vat_rate) if data.get("prices_include_vat", True) else total * vat_rate
    summary = [
        ("المجموع الفرعي", money(float(data["subtotal"]))),
        ("رسوم التوصيل", money(float(data["delivery_fee"]))),
        ("الخصم", money(float(data["discount"]))),
        ("الضريبة المشمولة (15%)", money(vat)),
    ]
    for label, value in summary:
        c.setFillColor(MUTED)
        c.setFont("RiqArabic", 8.5)
        c.drawRightString(width - 145, summary_y, rtl(label))
        c.setFillColor(DEEP_BLUE)
        c.setFont("Helvetica", 9)
        c.drawRightString(width - 42, summary_y, value)
        summary_y -= 18

    c.setFillColor(DEEP_BLUE)
    c.roundRect(width - 260, summary_y - 31, 218, 38, 8, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("RiqArabicBold", 11)
    c.drawRightString(width - 145, summary_y - 17, rtl("الإجمالي المدفوع"))
    c.setFont("Helvetica-Bold", 11)
    c.drawRightString(width - 54, summary_y - 17, money(total))

    qr_payload = "|".join([
        str(data["seller_name"]),
        str(data["seller_vat_number"]),
        str(data["issued_at"]),
        f"{total:.2f}",
        f"{vat:.2f}",
    ])
    qr = qrcode.make(qr_payload)
    qr_buffer = io.BytesIO()
    qr.save(qr_buffer, format="PNG")
    qr_buffer.seek(0)
    c.setFillColor(colors.white)
    c.roundRect(42, 62, width - 84, 118, 12, fill=1, stroke=0)
    c.setStrokeColor(LINE)
    c.roundRect(42, 62, width - 84, 118, 12, fill=0, stroke=1)
    c.setFillColor(PALE_BLUE)
    c.roundRect(54, 74, 94, 94, 10, fill=1, stroke=0)
    c.drawImage(ImageReader(qr_buffer), 63, 83, 76, 76, mask="auto")

    c.setFillColor(DEEP_BLUE)
    c.setFont("RiqArabicBold", 9.5)
    c.drawRightString(width - 56, 157, rtl(data["seller_name"]))
    c.setFillColor(MUTED)
    c.setFont("RiqArabic", 8)
    c.drawRightString(width - 56, 140, rtl(f"الرقم الضريبي: {data['seller_vat_number']}"))
    c.drawRightString(width - 56, 124, rtl(f"السجل التجاري: {data.get('seller_cr_number', '')}"))
    c.drawRightString(width - 56, 108, rtl(f"الرقم الوطني الموحد: {data.get('seller_unified_number', '')}"))
    c.drawRightString(width - 56, 92, rtl(data["seller_address"]))
    c.setFillColor(BLUE)
    c.setFont("RiqArabicBold", 8)
    c.drawRightString(width - 56, 76, rtl("شكرًا لطلبك من متجر ريق. نسعد دائمًا بخدمتك."))

    if data.get("preview", False):
        c.saveState()
        c.setFillAlpha(0.07)
        c.setFillColor(colors.red)
        c.setFont("RiqArabicBold", 42)
        c.translate(width / 2, height / 2)
        c.rotate(35)
        c.drawCentredString(0, 0, rtl("نموذج تجريبي غير معتمد"))
        c.restoreState()

    c.setStrokeColor(LINE)
    c.line(42, 48, width - 42, 48)
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 7.5)
    c.drawCentredString(width / 2, 34, "Riq Store | xn--wgb8axa.com | Riyadh, Saudi Arabia")
    c.save()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", type=Path)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    create_pdf(load_data(args.data), args.output)
    print(args.output.resolve())


if __name__ == "__main__":
    main()
