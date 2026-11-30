/**
 * radius_chart.js - Concentric Arcs, PDF Overlay, and 3-Point Rim Circle Fitting
 * Accurately models Appendix B Radius Chart (1 cm to 25 cm radii / 2 cm to 50 cm diameter)
 */

class RadiusChartManager {
    constructor(canvas, state) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.state = state;

        // Chart display configuration
        this.showOverlay = false;
        this.overlayMode = 'dynamic'; // 'dynamic' (vector arcs) or 'image' (transparent PDF overlay)
        this.opacity = 0.75;
        this.highlightRadiusCm = 9.0; // Currently matched or selected radius

        // Chart origin on canvas
        this.origin = { x: 400, y: 120 }; // Typically aligned with stance line
        this.chartRotation = 0; // in degrees

        // 3-point fitting state
        this.fitPoints = [];
        this.isFittingActive = false;
        this.fittedCircle = null;

        // PDF image asset
        this.pdfOverlayImg = new Image();
        this.pdfOverlayImg.src = 'static/assets/radius_chart_transparent.png';
        this.pdfLoaded = false;
        this.pdfOverlayImg.onload = () => {
            this.pdfLoaded = true;
        };
    }

    /**
     * Draw the radius chart arcs or image overlay
     */
    draw() {
        if (!this.showOverlay) return;

        const ctx = this.ctx;
        ctx.save();
        ctx.globalAlpha = this.opacity;

        const pxPerMm = this.state.pixelsPerMm || 2.0;
        const pxPerCm = pxPerMm * 10;

        if (this.overlayMode === 'image' && this.pdfLoaded) {
            // Draw original PDF overlay image
            ctx.save();
            ctx.translate(this.origin.x, this.origin.y);
            ctx.rotate((this.chartRotation * Math.PI) / 180);
            // In the PDF, 72 pt/in = 28.346 pt/cm. Scale image so 1 cm matches pxPerCm
            // PDF is 612x792 pt, rendered at 300 DPI (approx 118.1 px/cm)
            const scaleFactor = pxPerCm / 118.1;
            const w = this.pdfOverlayImg.width * scaleFactor;
            const h = this.pdfOverlayImg.height * scaleFactor;
            // Draw image aligned to origin
            ctx.drawImage(this.pdfOverlayImg, -w * 0.92, -h * 0.035, w, h);
            ctx.restore();
        } else {
            // Draw Dynamic Vector Concentric Arcs (1 cm to 25 cm)
            ctx.save();
            ctx.translate(this.origin.x, this.origin.y);
            ctx.rotate((this.chartRotation * Math.PI) / 180);

            // Draw center point / handle
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.arc(0, 0, 5, 0, Math.PI * 2);
            ctx.fill();

            // Draw baseline (horizontal & vertical angle axes)
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.6)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(26 * pxPerCm, 0);
            ctx.moveTo(0, 0);
            ctx.lineTo(0, 26 * pxPerCm);
            ctx.stroke();

            // Concentric arcs from 1 cm to 25 cm
            for (let rCm = 1; rCm <= 25; rCm++) {
                const rPx = rCm * pxPerCm;
                const isSelected = Math.abs(rCm - this.state.rimRadiusCm) < 0.25;

                ctx.beginPath();
                // Arc from 0 to 90 degrees (or 180 degrees)
                ctx.arc(0, 0, rPx, 0, Math.PI / 2, false);

                if (isSelected) {
                    ctx.strokeStyle = '#dc2626'; // Highlighted red
                    ctx.lineWidth = 3.0;
                } else if (rCm % 5 === 0) {
                    ctx.strokeStyle = '#1e293b'; // Major 5cm line
                    ctx.lineWidth = 1.8;
                } else {
                    ctx.strokeStyle = '#64748b'; // Standard 1cm line
                    ctx.lineWidth = 0.9;
                }
                ctx.stroke();

                // Millimeter sub-ticks (at 5mm intermediate marks)
                if (pxPerCm >= 20) {
                    const rMidPx = (rCm - 0.5) * pxPerCm;
                    ctx.beginPath();
                    ctx.arc(0, 0, rMidPx, 0, Math.PI / 2, false);
                    ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
                    ctx.lineWidth = 0.5;
                    ctx.setLineDash([2, 4]);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }

                // Label along the arc
                ctx.fillStyle = isSelected ? '#dc2626' : '#1e293b';
                ctx.font = isSelected ? 'bold 11px sans-serif' : '9px sans-serif';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                // Text at horizontal axis
                ctx.fillText(`${rCm}`, rPx + 3, -8);
                // Text at 45-degree angle
                const angle45 = Math.PI / 4;
                const tx = rPx * Math.cos(angle45);
                const ty = rPx * Math.sin(angle45);
                ctx.fillText(`${rCm}`, tx + 2, ty + 2);
            }

            // Appendix B Header Label
            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 12px Inter, system-ui, sans-serif';
            ctx.fillText('RADIUS CHART (1 - 25 cm)', 20, -20);

            ctx.restore();
        }

        // 3. Draw 3-point Circle Fit helper
        if (this.fitPoints.length > 0) {
            ctx.save();
            for (let i = 0; i < this.fitPoints.length; i++) {
                const pt = this.fitPoints[i];
                ctx.fillStyle = '#2563eb';
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = '#ffffff';
                ctx.font = 'bold 10px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(`${i + 1}`, pt.x, pt.y + 4);
            }

            // If fitted circle exists, draw circle contour
            if (this.fittedCircle) {
                const { center, radius } = this.fittedCircle;
                ctx.beginPath();
                ctx.strokeStyle = '#2563eb';
                ctx.lineWidth = 2.5;
                ctx.setLineDash([6, 4]);
                ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);

                // Draw center point
                ctx.fillStyle = '#2563eb';
                ctx.beginPath();
                ctx.arc(center.x, center.y, 4, 0, Math.PI * 2);
                ctx.fill();

                // Draw radius line & readout
                const p1 = this.fitPoints[0];
                ctx.beginPath();
                ctx.strokeStyle = '#2563eb';
                ctx.lineWidth = 1.5;
                ctx.moveTo(center.x, center.y);
                ctx.lineTo(p1.x, p1.y);
                ctx.stroke();

                const midX = (center.x + p1.x) / 2;
                const midY = (center.y + p1.y) / 2;
                const rCm = (radius / (pxPerMm * 10)).toFixed(1);
                const dCm = (2 * radius / (pxPerMm * 10)).toFixed(1);

                ctx.fillStyle = '#2563eb';
                ctx.font = 'bold 12px sans-serif';
                ctx.fillText(`R = ${rCm} cm (Ø ${dCm} cm)`, midX + 10, midY);
            }
            ctx.restore();
        }

        ctx.restore();
    }

    start3PointFit() {
        this.isFittingActive = true;
        this.fitPoints = [];
        this.fittedCircle = null;
    }

    cancel3PointFit() {
        this.isFittingActive = false;
        this.fitPoints = [];
        this.fittedCircle = null;
    }

    addFitPoint(x, y) {
        if (!this.isFittingActive) return null;

        this.fitPoints.push({ x, y });

        if (this.fitPoints.length === 3) {
            const fit = this.calculateCircumcircle(this.fitPoints[0], this.fitPoints[1], this.fitPoints[2]);
            if (fit) {
                this.fittedCircle = fit;
                this.isFittingActive = false;

                const pxPerMm = this.state.pixelsPerMm || 2.0;
                const radiusCm = fit.radius / (pxPerMm * 10);
                const diameterCm = 2 * radiusCm;

                // Update state
                this.state.rimRadiusCm = Math.round(radiusCm * 10) / 10;
                this.state.rimDiameterCm = Math.round(diameterCm * 10) / 10;

                return {
                    center: fit.center,
                    radiusPx: fit.radius,
                    radiusCm: this.state.rimRadiusCm,
                    diameterCm: this.state.rimDiameterCm
                };
            }
        }
        return null;
    }

    /**
     * Exact circumcircle through 3 points (x1,y1), (x2,y2), (x3,y3)
     */
    calculateCircumcircle(p1, p2, p3) {
        const d = 2 * (p1.x * (p2.y - p3.y) + p2.x * (p3.y - p1.y) + p3.x * (p1.y - p2.y));
        if (Math.abs(d) < 1e-6) return null; // Collinear points

        const p1Sq = p1.x * p1.x + p1.y * p1.y;
        const p2Sq = p2.x * p2.x + p2.y * p2.y;
        const p3Sq = p3.x * p3.x + p3.y * p3.y;

        const ux = (p1Sq * (p2.y - p3.y) + p2Sq * (p3.y - p1.y) + p3Sq * (p1.y - p2.y)) / d;
        const uy = (p1Sq * (p3.x - p2.x) + p2Sq * (p1.x - p3.x) + p3Sq * (p2.x - p1.x)) / d;

        const radius = Math.sqrt((p1.x - ux) * (p1.x - ux) + (p1.y - uy) * (p1.y - uy));

        return {
            center: { x: ux, y: uy },
            radius: radius
        };
    }
}

window.RadiusChartManager = RadiusChartManager;
