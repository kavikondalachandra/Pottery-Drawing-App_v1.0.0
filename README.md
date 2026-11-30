# Pottery Profile Arch-Draw (Ceramic Technical Drawing & Metric Reconstruction)

A user-friendly, cross-platform, publication-grade application designed for archaeologists, ceramic specialists, and illustrators to document pottery sherds and reconstruct vessel profiles.
Concept Designed & Developed by K.S.Chandra, 2026, kavikondalaschandra@gmail.com

---

## 🌟 Key Features

1. **Multi-Source Image Input**:
   - **Flatbed Scanner**: Direct import for high-resolution flatbed scans (JPG, PNG, TIFF, PDF) with standard DPI presets (300 DPI, 600 DPI).
   - **Device Camera / Webcam**: Live WebRTC video stream with rear/document camera selection, alignment reticles, and one-click snapshot capture.
   - **Preloaded Archaeological Samples**: 3 calibrated sample sherds (Carinated Red-Slip Bowl, Storage Jar with Grooves, and Fine Ware Beaker) for instant demonstration.

2. **Metric Grid Frame & Stance Alignment**:
   - Calibrated millimeter and centimeter grid frame.
   - **Rim Stance Baseline**: Horizontal reference line to ensure the vessel rim lip sits flush.
   - **2-Point Auto-Leveling**: Click two points along the rim lip to automatically rotate and level the sherd horizontally to $0.0^\circ$.
   - Fine rotation controls ($\pm 0.1^\circ, \pm 1^\circ, \pm 5^\circ$).

3. **Rim Size & Diameter Measurement (Appendix B Radius Chart)**:
   - Interactive replica of the **Appendix B: Radius Chart** with concentric arcs from **1 cm to 25 cm radii** (diameters **2 cm to 50 cm**).
   - Dynamic vector arcs with mm sub-ticks, centimeter labels, and adjustable opacity.
   - **3-Point Rim Circle Fit**: Click 3 points along the broken rim curvature to automatically compute circumcircle center $(x_c, y_c)$, Rim Radius ($R$), Rim Diameter ($2R$), and highlight the matching arc on the Radius Chart!
   - Manual slider and direct numeric input for fine adjustment.

4. **Digital Caliper Wall Thickness Measurement**:
   - Point-to-point caliper tool across vessel wall.
   - Multi-point measurement logging: Rim Lip, Neck, Body Wall, Carination, Base.
   - Real-time readout of Minimum, Maximum, and Average wall thickness in millimeters.

5. **Archaeological Profile Drawing Engine**:
   - Conforms to international archaeological illustration standards (Orton, Tyers, Vince, Peacock).
   - **Central Vertical Axis**: Centerline of rotational symmetry (dash-dot line).
   - **Top Rim Line**: Horizontal diameter line ($2R$) connecting left and right rim lips.
   - **Left View (Inside View - Section)**: Depicts the wall thickness cross-section rendered in **Solid Black** (`#000000`) or **45° Hatching**.
   - **Right View (Outer View - Elevation)**: Mirrored exterior outline profile in black, showing vessel surface shape.
   - **Exterior Details**: Horizontal grooves, cordons, carination ridges, slip bands, wheel marks, and decorative details.
   - **Scale Bar**: Standard 5 cm alternating black/white 1 cm blocks.
   - **Title Block / Metadata**: Sherd ID, Site, Vessel Class, Rim Diameter ($\varnothing$), Wall Thickness range, and Scale.

6. **Publication-Grade Multi-Format Export**:
   - **JPG**: 300 DPI high-resolution black on white export.
   - **PNG**: Lossless raster export with optional transparent background.
   - **PDF**: Complete publication plate with title block, metadata table, scale bar, and technical drawing (generated client-side via jsPDF or server-side via ReportLab).

---

## 🚀 How to Run

You have **three flexible ways** to run the app:

### Option 1: One-Click Startup (Windows)
Double-click `Start_Pottery_App.bat` in `C:\Users\DuDu-PC\Downloads\Drawing`. It will start the Python server and open your default browser automatically.

### Option 2: Python Command Line
In Visual Studio Code or PowerShell:
```powershell
py run_app.py
```
Then navigate to: `http://localhost:8080/index.html`

### Option 3: Standalone Zero-Install HTML App (Any OS)
Double-click `pottery_profile_app.html`.
It runs directly in Google Chrome, Microsoft Edge, Mozilla Firefox, Apple Safari, or mobile browsers with **zero server dependencies** and **full offline support**!

---

## 📂 Project Structure

```
Drawing/
├── Start_Pottery_App.bat           # Windows one-click batch launcher
├── run_app.py                      # Python launcher script
├── pottery_profile_app.html        # 100% standalone single-file distribution
├── Radius Chart.pdf                # Original Appendix B radius chart
├── app/
│   ├── index.html                  # Main web application
│   ├── server.py                   # Python server (HTTP, OpenCV, ReportLab PDF)
│   ├── static/
│   │   ├── css/
│   │   │   └── style.css           # Modern archaeological interface styling
│   │   ├── js/
│   │   │   ├── app.js              # Application controller & state coordinator
│   │   │   ├── grid.js             # Metric grid, stance line & 2-point auto-leveler
│   │   │   ├── radius_chart.js     # Appendix B concentric arcs & 3-point circle fitting
│   │   │   ├── thickness.js        # Digital caliper & multi-point thickness log
│   │   │   ├── drawing_engine.js   # Left section, right elevation, details & scale bar
│   │   │   ├── camera.js           # WebRTC camera, scanner upload & sample loader
│   │   │   ├── export.js           # JPG, PNG, and PDF multi-format export
│   │   │   └── jspdf.umd.min.js    # Bundled offline jsPDF library
│   │   └── assets/
│   │       ├── radius_chart_transparent.png  # Transparent Appendix B chart overlay
│   │       ├── sample_sherd_1.png            # Carinated Red-Slip Bowl sample
│   │       ├── sample_sherd_2.png            # Storage Jar with Grooves sample
│   │       └── sample_sherd_3.png            # Fine Ware Beaker sample
│   └── tests/
│       └── test_app.py             # Automated test suite (5 tests passing)
```

---

## 🧪 Running Automated Tests
Run the test suite with:
```powershell
py app/tests/test_app.py
```
Tests verify circle fitting algorithms, metric conversions, profile mirroring, ReportLab PDF generation, and drawing geometry.
