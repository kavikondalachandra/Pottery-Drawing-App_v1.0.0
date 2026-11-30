#!/usr/bin/env python3
"""
Pottery Profile Drawing App - Backend Server
Provides local HTTP serving, OpenCV contour detection, 3-point circle fitting,
and publication-grade ReportLab PDF generation.
"""

import os
import sys
import json
import math
import base64
import io
import webbrowser
from http.server import HTTPServer, SimpleHTTPRequestHandler
import urllib.parse

try:
    import cv2
    import numpy as np
    HAVE_CV2 = True
except ImportError:
    HAVE_CV2 = False
    print("Notice: OpenCV not installed, contour auto-detection fallback enabled.")

try:
    from reportlab.lib.pagesizes import letter, A4
    from reportlab.pdfgen import canvas as pdf_canvas
    from reportlab.lib import colors
    from reportlab.lib.units import cm, mm, inch
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image as RLImage, Table, TableStyle
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    HAVE_REPORTLAB = True
except ImportError:
    HAVE_REPORTLAB = False
    print("Notice: ReportLab not installed, PDF export fallback enabled.")

from PIL import Image

PORT = 8080
BASE_DIR = os.path.dirname(os.path.abspath(__file__))


def fit_circle_kasa(points):
    """
    Fits a circle to 3 or more 2D points using algebraic least squares (Kasa's method).
    Returns (xc, yc, radius, rmse).
    """
    pts = np.array(points, dtype=np.float64)
    if len(pts) < 3:
        return None

    # Solve system: A * [D, E, F].T = B
    # Where x^2 + y^2 + D*x + E*y + F = 0
    # xc = -D/2, yc = -E/2, R = sqrt(xc^2 + yc^2 - F)
    x = pts[:, 0]
    y = pts[:, 1]
    A = np.column_stack([x, y, np.ones(len(x))])
    B = -(x**2 + y**2)

    try:
        sol, residuals, rank, s = np.linalg.lstsq(A, B, rcond=None)
        D, E, F = sol
        xc = -D / 2.0
        yc = -E / 2.0
        r_sq = xc**2 + yc**2 - F
        if r_sq <= 0:
            return None
        r = math.sqrt(r_sq)

        # Compute RMSE
        distances = np.sqrt((x - xc)**2 + (y - yc)**2)
        rmse = float(np.sqrt(np.mean((distances - r)**2)))

        return {
            "center": [float(xc), float(yc)],
            "radius": float(r),
            "diameter": float(2 * r),
            "rmse": rmse,
            "points_count": len(points)
        }
    except Exception as e:
        print(f"Circle fit error: {e}")
        return None


def detect_sherd_contour(image_bytes):
    """
    Uses OpenCV to extract the outer and inner contours of a pottery sherd.
    """
    if not HAVE_CV2:
        return {"error": "OpenCV not available on server."}

    try:
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if img is None:
            return {"error": "Failed to decode image"}

        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        # Apply Gaussian blur
        blurred = cv2.GaussianBlur(gray, (5, 5), 0)

        # Otsu thresholding
        _, thresh = cv2.threshold(blurred, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)

        # Morphological operations to clean noise
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
        opened = cv2.morphologyEx(thresh, cv2.MORPH_OPEN, kernel, iterations=2)
        closed = cv2.morphologyEx(opened, cv2.MORPH_CLOSE, kernel, iterations=2)

        # Find contours
        contours, hierarchy = cv2.findContours(closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_TC89_KCOS)
        if not contours:
            return {"contours": []}

        # Filter out tiny noise contours
        valid_contours = []
        for c in contours:
            area = cv2.contourArea(c)
            if area > 100:  # Minimum area threshold
                # Simplify polygon slightly
                epsilon = 0.005 * cv2.arcLength(c, True)
                approx = cv2.approxPolyDP(c, epsilon, True)
                pts = [[int(pt[0][0]), int(pt[0][1])] for pt in approx]
                valid_contours.append({"points": pts, "area": float(area)})

        # Sort descending by area
        valid_contours.sort(key=lambda x: x["area"], reverse=True)

        return {"contours": valid_contours[:5]}
    except Exception as e:
        return {"error": str(e)}


def generate_publication_pdf(data):
    """
    Generates a publication-quality archaeological plate PDF using ReportLab.
    """
    if not HAVE_REPORTLAB:
        return None

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=20 * mm,
        rightMargin=20 * mm,
        topMargin=20 * mm,
        bottomMargin=20 * mm
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        'ArchTitle',
        parent=styles['Heading1'],
        fontName='Helvetica-Bold',
        fontSize=18,
        leading=22,
        textColor=colors.black,
        alignment=1, # Center
        spaceAfter=10
    )
    subtitle_style = ParagraphStyle(
        'ArchSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=10,
        textColor=colors.HexColor('#444444'),
        alignment=1,
        spaceAfter=15
    )

    story = []

    # Title & Subtitle
    story.append(Paragraph("ARCHAEOLOGICAL CERAMIC PROFILE REPORT", title_style))
    story.append(Paragraph("Technical Profile Drawing & Metric Reconstruction", subtitle_style))

    # Add Drawing Image if provided
    drawing_b64 = data.get("drawing_image")
    if drawing_b64:
        if "," in drawing_b64:
            drawing_b64 = drawing_b64.split(",", 1)[1]
        img_bytes = base64.b64decode(drawing_b64)
        drawing_io = io.BytesIO(img_bytes)
        # Target width 160 mm, calculate height proportionally
        pil_img = Image.open(drawing_io)
        w, h = pil_img.size
        target_w = 160 * mm
        target_h = target_w * (h / w)
        if target_h > 120 * mm:
            target_h = 120 * mm
            target_w = target_h * (w / h)
        story.append(RLImage(io.BytesIO(img_bytes), width=target_w, height=target_h))
        story.append(Spacer(1, 10))

    # Metadata Table
    site = data.get("site", "N/A")
    sherd_id = data.get("sherd_id", "SHERD-001")
    vessel_type = data.get("vessel_type", "Ceramic Vessel")
    rim_radius = data.get("rim_radius", "N/A")
    rim_diameter = data.get("rim_diameter", "N/A")
    thickness_min = data.get("thickness_min", "N/A")
    thickness_max = data.get("thickness_max", "N/A")
    scale = data.get("scale", "1:1")
    date_str = data.get("date", "")

    table_data = [
        ["Sherd / Object ID:", sherd_id, "Excavation / Site:", site],
        ["Vessel Class / Form:", vessel_type, "Drawing Scale:", scale],
        ["Rim Radius (R):", f"{rim_radius} cm", "Rim Diameter (2R):", f"{rim_diameter} cm"],
        ["Wall Thickness:", f"{thickness_min} - {thickness_max} mm", "Date / Documented:", date_str],
    ]

    t = Table(table_data, colWidths=[40 * mm, 45 * mm, 40 * mm, 45 * mm])
    t.setStyle(TableStyle([
        ('FONTNAME', (0, 0), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 0), (-1, -1), 9),
        ('FONTNAME', (0, 0), (0, -1), 'Helvetica-Bold'),
        ('FONTNAME', (2, 0), (2, -1), 'Helvetica-Bold'),
        ('TEXTCOLOR', (0, 0), (-1, -1), colors.black),
        ('BACKGROUND', (0, 0), (0, -1), colors.HexColor('#F4F4F4')),
        ('BACKGROUND', (2, 0), (2, -1), colors.HexColor('#F4F4F4')),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#CCCCCC')),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
    ]))
    story.append(t)
    story.append(Spacer(1, 15))

    # Notes & Conventions
    notes_style = ParagraphStyle(
        'ArchNotes',
        parent=styles['Normal'],
        fontName='Helvetica-Oblique',
        fontSize=8,
        textColor=colors.HexColor('#555555'),
        alignment=0
    )
    notes_text = (
        "<b>Drawing Conventions:</b> Left profile depicts the vessel cross-section (wall thickness, rendered in solid black). "
        "Right profile depicts the vessel exterior elevation with surface details and carinations. "
        "The central vertical axis denotes the vessel rotational centerline. "
        "Measurements determined using calibrated radius chart and stance horizontal alignment."
    )
    story.append(Paragraph(notes_text, notes_style))

    # Build PDF
    doc.build(story)
    buffer.seek(0)
    return buffer.getvalue()


class PotteryAppHandler(SimpleHTTPRequestHandler):
    """Custom HTTP handler serving static files and API endpoints."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def do_GET(self):
        # Redirect root to /index.html
        if self.path == "/" or self.path == "":
            self.send_response(302)
            self.send_header("Location", "/index.html")
            self.end_headers()
            return

        if self.path == "/api/status":
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            resp = {
                "status": "online",
                "opencv": HAVE_CV2,
                "reportlab": HAVE_REPORTLAB
            }
            self.wfile.write(json.dumps(resp).encode("utf-8"))
            return

        super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)

        if parsed.path == "/api/fit-circle":
            length = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(length)
            try:
                data = json.loads(body.decode("utf-8"))
                pts = data.get("points", [])
                res = fit_circle_kasa(pts)
                if res:
                    self._send_json(200, res)
                else:
                    self._send_json(400, {"error": "Unable to fit circle to points."})
            except Exception as e:
                self._send_json(500, {"error": str(e)})
            return

        if parsed.path == "/api/detect-contour":
            length = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(length)
            try:
                data = json.loads(body.decode("utf-8"))
                img_data = data.get("image", "")
                if "," in img_data:
                    img_data = img_data.split(",", 1)[1]
                img_bytes = base64.b64decode(img_data)
                res = detect_sherd_contour(img_bytes)
                self._send_json(200, res)
            except Exception as e:
                self._send_json(500, {"error": str(e)})
            return

        if parsed.path == "/api/export-pdf":
            length = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(length)
            try:
                data = json.loads(body.decode("utf-8"))
                pdf_bytes = generate_publication_pdf(data)
                if pdf_bytes:
                    self.send_response(200)
                    self.send_header("Content-Type", "application/pdf")
                    self.send_header("Content-Disposition", 'attachment; filename="pottery_profile_report.pdf"')
                    self.send_header("Content-Length", str(len(pdf_bytes)))
                    self.end_headers()
                    self.wfile.write(pdf_bytes)
                else:
                    self._send_json(500, {"error": "ReportLab not available on server."})
            except Exception as e:
                self._send_json(500, {"error": str(e)})
            return

        self.send_error(404, "Endpoint not found")

    def _send_json(self, status, payload):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(json.dumps(payload).encode("utf-8"))


def start_server(port=PORT, open_browser=True):
    """Starts the pottery app web server with automatic port fallback."""
    import time
    import threading

    httpd = None
    active_port = port
    candidate_ports = [port, 8081, 8082, 8085, 8090, 8888]
    if port not in candidate_ports:
        candidate_ports.insert(0, port)

    for p in candidate_ports:
        try:
            server_address = ('127.0.0.1', p)
            httpd = HTTPServer(server_address, PotteryAppHandler)
            active_port = p
            break
        except OSError:
            continue

    if not httpd:
        print("Error: Could not bind to any candidate port.")
        return

    url = f"http://127.0.0.1:{active_port}/index.html"
    print(f"\n============================================================")
    print(f"  POTTERY PROFILE DRAWING APP SERVER")
    print(f"  Running at: {url}")
    print(f"  OpenCV Acceleration: {'Active' if HAVE_CV2 else 'Disabled'}")
    print(f"  ReportLab PDF Engine: {'Active' if HAVE_REPORTLAB else 'Disabled'}")
    print(f"============================================================\n")

    if open_browser:
        def _open():
            time.sleep(0.6)
            webbrowser.open(url)
        threading.Thread(target=_open, daemon=True).start()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server.")
        httpd.server_close()


if __name__ == "__main__":
    p = PORT
    if len(sys.argv) > 1:
        try:
            p = int(sys.argv[1])
        except ValueError:
            pass
    start_server(p)
