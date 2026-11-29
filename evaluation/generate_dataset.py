import io
import json
from pathlib import Path

import cv2
import numpy as np
import openpyxl
import pymupdf
from PIL import Image

DATASET_DIR = Path(__file__).resolve().parent / "dataset"
GROUND_TRUTH_PATH = Path(__file__).resolve().parent / "ground_truth.json"


def _write_pdf(filename: str, pages_text: list[str]) -> None:
    doc = pymupdf.open()
    for text in pages_text:
        page = doc.new_page()
        page.insert_text((64, 72), text, fontsize=11)
    doc.save(str(DATASET_DIR / filename))
    doc.close()


def _render_text_canvas(lines: list[str], angle: float = 0.0) -> np.ndarray:
    canvas = np.full((900, 1200), 255, dtype=np.uint8)
    y = 95
    for line in lines:
        cv2.putText(canvas, line, (65, y), cv2.FONT_HERSHEY_SIMPLEX, 0.95, 0, 2)
        y += 62

    if angle != 0.0:
        matrix = cv2.getRotationMatrix2D((600, 450), angle, 1.0)
        canvas = cv2.warpAffine(canvas, matrix, (1200, 900), borderValue=255)
    return canvas


def _write_image(filename: str, lines: list[str], fmt: str, angle: float = 0.0) -> None:
    canvas = _render_text_canvas(lines, angle=angle)
    Image.fromarray(canvas).save(str(DATASET_DIR / filename), format=fmt)


def _write_multiframe_tiff(filename: str, pages_lines: list[list[str]]) -> None:
    frames = [Image.fromarray(_render_text_canvas(lines)) for lines in pages_lines]
    frames[0].save(
        str(DATASET_DIR / filename),
        format="TIFF",
        save_all=True,
        append_images=frames[1:],
    )


def _write_hybrid_multipage_pdf(filename: str) -> None:
    doc = pymupdf.open()
    p1 = doc.new_page()
    p1.insert_text(
        (64, 72),
        "\n".join([
            "TAX INVOICE",
            "Invoice Number: CG-2026-107",
            "Invoice Date: 2026-11-22",
            "Supplier: CareGuide Logistics Ltd",
            "Customer: Cottage Care Central",
            "Item: Bulk Medical Cotton Rolls | Qty: 10 | Unit Price: 25.00 | Amount: 250.00",
            "Item: Sterile Bandage Pack | Qty: 5 | Unit Price: 20.00 | Amount: 100.00",
            "Subtotal: 350.00 USD",
            "Tax: 35.00 USD",
            "Total: 385.00 USD",
        ]),
        fontsize=11,
    )

    scan_canvas = _render_text_canvas([
        "DELIVERY RECEIPT ATTACHMENT",
        "Invoice Ref: CG-2026-107",
        "Verified Warehouse Dispatch: 385.00 USD",
    ])
    buf = io.BytesIO()
    Image.fromarray(scan_canvas).save(buf, format="PNG")
    p2 = doc.new_page()
    p2.insert_image(pymupdf.Rect(48, 48, 560, 420), stream=buf.getvalue())

    for page_num in range(3, 51):
        p = doc.new_page()
        p.insert_text(
            (64, 72),
            f"Appendix Page {page_num} of 50 - Packing Manifest for CG-2026-107 - Box #{page_num - 2}",
            fontsize=11,
        )

    doc.save(str(DATASET_DIR / filename))
    doc.close()


def _write_excel_ledger(filename: str) -> None:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Payables_Ledger"
    ws.append(["CareGuide Monthly Payables Reconciliation"])
    ws.append(["Generated: 2026-11-29"])
    ws.append([])
    ws.append(["Invoice No", "Supplier", "Currency", "Subtotal", "Tax", "Grand Total"])
    ws.append(["CG-2026-101", "CareGuide Medical Supplies", "USD", 150.0, 15.0, 165.0])
    ws.append(["CG-2026-104", "Apex Diagnostics Ltd", "USD", 200.0, 20.0, 999.0])

    summary = wb.create_sheet("Notes")
    summary.append(["Department", "Reviewer"])
    summary.append(["Finance", "Audit Team"])
    wb.save(str(DATASET_DIR / filename))


def main() -> None:
    DATASET_DIR.mkdir(parents=True, exist_ok=True)

    _write_pdf(
        "01_digital_invoice_clean.pdf",
        [
            "\n".join([
                "TAX INVOICE",
                "Invoice Number: CG-2026-101",
                "Invoice Date: 2026-11-20",
                "Supplier: CareGuide Medical Supplies",
                "Customer: Cottage Home Care",
                "1. Pulse Oximeter | Qty: 3 | Unit Price: 40.00 | Amount: 120.00",
                "2. Digital Thermometer | Qty: 2 | Unit Price: 15.00 | Amount: 30.00",
                "Subtotal: 150.00 USD",
                "Tax: 15.00 USD",
                "Total: 165.00 USD",
            ])
        ],
    )

    _write_pdf(
        "02_digital_invoice_math_error.pdf",
        [
            "\n".join([
                "INVOICE",
                "Invoice Number: CG-2026-102",
                "Invoice Date: 2026-11-21",
                "Supplier: Bengal Pharma Corp",
                "Customer: Cottage Home Care",
                "1. Saline Solution | Qty: 5 | Unit Price: 20.00 | Amount: 100.00",
                "Subtotal: 100.00 USD",
                "Tax: 10.00 USD",
                "Total: 145.00 USD",
            ])
        ],
    )

    _write_pdf(
        "03_digital_invoice_missing_fields.pdf",
        [
            "\n".join([
                "RECEIPT",
                "Supplier: GreenMed Distributors",
                "Item: Surgical Masks | Qty: 10 | Unit Price: 5.00 | Amount: 50.00",
                "Total: 50.00 USD",
            ])
        ],
    )

    _write_image(
        "04_scanned_invoice_clean.png",
        [
            "COMMERCIAL INVOICE",
            "Invoice Number: CG-2026-104",
            "Invoice Date: 2026-11-23",
            "Supplier: Apex Diagnostics Ltd",
            "Customer: Cottage Care Clinic",
            "Blood Pressure Monitor Qty 4 x 50.00 = 200.00",
            "Subtotal: 200.00 USD",
            "Tax: 20.00 USD",
            "Total: 220.00 USD",
        ],
        fmt="PNG",
    )

    _write_image(
        "05_scanned_invoice_tilted.jpg",
        [
            "TAX INVOICE",
            "Invoice Number: CG-2026-105",
            "Invoice Date: 2026-11-24",
            "Supplier: Metro Health Systems",
            "Customer: Care Guide BD",
            "Nebulizer Kit Qty 3 x 80.00 = 240.00",
            "Subtotal: 240.00 USD",
            "Tax: 0.00 USD",
            "Total: 240.00 USD",
        ],
        fmt="JPEG",
        angle=4.5,
    )

    _write_multiframe_tiff(
        "06_multiframe_tiff_invoice.tiff",
        [
            [
                "INVOICE PAGE 1",
                "Invoice Number: CG-2026-106",
                "Invoice Date: 2026-11-25",
                "Supplier: Dhaka MedTech",
                "Customer: Cottage Home Care",
            ],
            [
                "INVOICE PAGE 2 SUMMARY",
                "Wheelchair Standard Qty 1 x 300.00 = 300.00",
                "Subtotal: 300.00 USD",
                "Tax: 30.00 USD",
                "Total: 330.00 USD",
            ],
        ],
    )

    _write_hybrid_multipage_pdf("07_hybrid_multipage_50p.pdf")

    _write_pdf(
        "08_duplicate_or_cross_pdf.pdf",
        [
            "\n".join([
                "TAX INVOICE COPY",
                "Invoice Number: CG-2026-101",
                "Invoice Date: 2026-11-20",
                "Supplier: CareGuide Medical Supplies",
                "Customer: Cottage Home Care",
                "1. Pulse Oximeter | Qty: 3 | Unit Price: 40.00 | Amount: 120.00",
                "2. Digital Thermometer | Qty: 2 | Unit Price: 15.00 | Amount: 30.00",
                "Subtotal: 150.00 USD",
                "Tax: 15.00 USD",
                "Total: 165.00 USD",
            ])
        ],
    )

    _write_excel_ledger("09_ledger_invoices.xlsx")

    (DATASET_DIR / "10_ledger_summary.csv").write_text(
        "invoice_no;supplier;currency;total\nCG-2026-105;Metro Health Systems;USD;240.00\n",
        encoding="utf-8",
    )

    (DATASET_DIR / "11_corrupted_header.pdf").write_bytes(b"%PDF-1.4\ncorrupted-stream-bytes")
    (DATASET_DIR / "12_corrupted_fake.csv").write_bytes(b"\x89PNG\r\n\x1a\n\x00\x00\x00fake")

    ground_truth = {
        "documents": [
            {
                "filename": "01_digital_invoice_clean.pdf",
                "expectedOutcome": "COMPLETED",
                "expectedFields": {
                    "invoiceNumber": "CG-2026-101",
                    "invoiceDate": "2026-11-20",
                    "supplierName": "CareGuide Medical Supplies",
                    "customerName": "Cottage Home Care",
                    "currency": "USD",
                    "subtotal": 150.0,
                    "tax": 15.0,
                    "total": 165.0,
                },
                "expectedIssueRules": [],
            },
            {
                "filename": "02_digital_invoice_math_error.pdf",
                "expectedOutcome": "NEEDS_REVIEW",
                "expectedFields": {
                    "invoiceNumber": "CG-2026-102",
                    "invoiceDate": "2026-11-21",
                    "supplierName": "Bengal Pharma Corp",
                    "customerName": "Cottage Home Care",
                    "currency": "USD",
                    "subtotal": 100.0,
                    "tax": 10.0,
                    "total": 145.0,
                },
                "expectedIssueRules": ["TOTAL_MATH_MISMATCH"],
            },
            {
                "filename": "03_digital_invoice_missing_fields.pdf",
                "expectedOutcome": "NEEDS_REVIEW",
                "expectedFields": {
                    "invoiceNumber": None,
                    "invoiceDate": None,
                    "supplierName": "GreenMed Distributors",
                    "currency": "USD",
                    "total": 50.0,
                },
                "expectedIssueRules": ["MISSING_REQUIRED_FIELD"],
            },
            {
                "filename": "04_scanned_invoice_clean.png",
                "expectedOutcome": "COMPLETED",
                "expectedFields": {
                    "invoiceNumber": "CG-2026-104",
                    "invoiceDate": "2026-11-23",
                    "supplierName": "Apex Diagnostics Ltd",
                    "customerName": "Cottage Care Clinic",
                    "currency": "USD",
                    "subtotal": 200.0,
                    "tax": 20.0,
                    "total": 220.0,
                },
                "expectedIssueRules": [],
            },
            {
                "filename": "05_scanned_invoice_tilted.jpg",
                "expectedOutcome": "COMPLETED",
                "expectedFields": {
                    "invoiceNumber": "CG-2026-105",
                    "invoiceDate": "2026-11-24",
                    "supplierName": "Metro Health Systems",
                    "customerName": "Care Guide BD",
                    "currency": "USD",
                    "subtotal": 240.0,
                    "tax": 0.0,
                    "total": 240.0,
                },
                "expectedIssueRules": [],
            },
            {
                "filename": "06_multiframe_tiff_invoice.tiff",
                "expectedOutcome": "COMPLETED",
                "expectedFields": {
                    "invoiceNumber": "CG-2026-106",
                    "invoiceDate": "2026-11-25",
                    "supplierName": "Dhaka MedTech",
                    "customerName": "Cottage Home Care",
                    "currency": "USD",
                    "subtotal": 300.0,
                    "tax": 30.0,
                    "total": 330.0,
                },
                "expectedIssueRules": [],
            },
            {
                "filename": "07_hybrid_multipage_50p.pdf",
                "expectedOutcome": "COMPLETED",
                "expectedFields": {
                    "invoiceNumber": "CG-2026-107",
                    "invoiceDate": "2026-11-22",
                    "supplierName": "CareGuide Logistics Ltd",
                    "customerName": "Cottage Care Central",
                    "currency": "USD",
                    "subtotal": 350.0,
                    "tax": 35.0,
                    "total": 385.0,
                },
                "expectedIssueRules": [],
            },
            {
                "filename": "08_duplicate_or_cross_pdf.pdf",
                "expectedOutcome": "NEEDS_REVIEW",
                "expectedFields": {
                    "invoiceNumber": "CG-2026-101",
                    "invoiceDate": "2026-11-20",
                    "supplierName": "CareGuide Medical Supplies",
                    "customerName": "Cottage Home Care",
                    "currency": "USD",
                    "subtotal": 150.0,
                    "tax": 15.0,
                    "total": 165.0,
                },
                "expectedIssueRules": ["DUPLICATE_INVOICE_NUMBER"],
            },
            {
                "filename": "09_ledger_invoices.xlsx",
                "expectedOutcome": "COMPLETED",
                "expectedFields": None,
                "expectedIssueRules": [],
            },
            {
                "filename": "10_ledger_summary.csv",
                "expectedOutcome": "COMPLETED",
                "expectedFields": None,
                "expectedIssueRules": [],
            },
            {
                "filename": "11_corrupted_header.pdf",
                "expectedOutcome": "FAILED",
                "expectedFields": None,
                "expectedIssueRules": [],
            },
            {
                "filename": "12_corrupted_fake.csv",
                "expectedOutcome": "FAILED",
                "expectedFields": None,
                "expectedIssueRules": [],
            },
        ],
        "crossVerifications": [
            {
                "source": "01_digital_invoice_clean.pdf",
                "target": "08_duplicate_or_cross_pdf.pdf",
                "expectedType": "PDF_TO_PDF",
                "expectedStatus": "MATCHED",
            },
            {
                "source": "01_digital_invoice_clean.pdf",
                "target": "09_ledger_invoices.xlsx",
                "expectedType": "PDF_TO_EXCEL",
                "expectedStatus": "PARTIAL_MATCH",
            },
            {
                "source": "05_scanned_invoice_tilted.jpg",
                "target": "10_ledger_summary.csv",
                "expectedType": "PDF_TO_EXCEL",
                "expectedStatus": "MATCHED",
            },
        ],
    }

    GROUND_TRUTH_PATH.write_text(json.dumps(ground_truth, indent=2), encoding="utf-8")
    print(f"Generated {len(ground_truth['documents'])} dataset files in {DATASET_DIR}")


if __name__ == "__main__":
    main()
