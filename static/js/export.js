/**
 * export.js - Multi-Format Export Manager (JPG, PNG, PDF)
 * Strictly enforces high-contrast black (#000000) drawing on white (#ffffff)
 */

class ExportManager {
    constructor(drawingEngine, state) {
        this.drawingEngine = drawingEngine;
        this.state = state;
    }

    /**
     * Render high-resolution off-screen canvas for export
     */
    getHighResCanvas(dpi = 300, transparent = false) {
        // Standard A4 width at 300 DPI: ~2480 x 1754 px (landscape)
        const scaleFactor = dpi / 96;
        const baseW = 1000;
        const baseH = 700;

        const offCanvas = document.createElement('canvas');
        offCanvas.width = baseW * scaleFactor;
        offCanvas.height = baseH * scaleFactor;
        const ctx = offCanvas.getContext('2d');

        // Scale context
        ctx.scale(scaleFactor, scaleFactor);

        if (!transparent) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, baseW, baseH);
        }

        // Render archaeological drawing
        this.drawingEngine.renderArchaeologicalDrawing(ctx, baseW, baseH);

        return offCanvas;
    }

    /**
     * Export as JPG image
     */
    exportJPG(dpi = 300, filename = 'pottery_profile_drawing.jpg') {
        const canvas = this.getHighResCanvas(dpi, false); // JPG must be non-transparent
        canvas.toBlob((blob) => {
            if (!blob) return;
            this.triggerDownload(blob, filename);
        }, 'image/jpeg', 0.95);
    }

    /**
     * Export as PNG image (transparent or white background)
     */
    exportPNG(dpi = 300, transparent = false, filename = 'pottery_profile_drawing.png') {
        const canvas = this.getHighResCanvas(dpi, transparent);
        canvas.toBlob((blob) => {
            if (!blob) return;
            this.triggerDownload(blob, filename);
        }, 'image/png');
    }

    /**
     * Export as Archaeological PDF Report (Client-side jsPDF with Server fallback)
     */
    async exportPDF(includePhoto = false, filename = 'pottery_profile_report.pdf') {
        // First try server ReportLab export for maximum publication quality
        try {
            const canvas = this.getHighResCanvas(200, false);
            const drawingB64 = canvas.toDataURL('image/png');

            const payload = {
                sherd_id: this.state.sherdId || 'SHERD-001',
                site: this.state.siteName || 'Excavation Site',
                vessel_type: this.state.vesselType || 'Ceramic Vessel',
                rim_radius: this.state.rimRadiusCm || 9.0,
                rim_diameter: this.state.rimDiameterCm || 18.0,
                thickness_min: this.state.thicknessMinMm || 4.5,
                thickness_max: this.state.thicknessMaxMm || 7.2,
                scale: this.drawingEngine.drawingScale === 1.0 ? '1:1' : '1:2',
                date: new Date().toLocaleDateString(),
                drawing_image: drawingB64
            };

            const response = await fetch('/api/export-pdf', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                const blob = await response.blob();
                this.triggerDownload(blob, filename);
                return;
            }
        } catch (e) {
            console.log('Server PDF unavailable, falling back to client-side jsPDF:', e);
        }

        // Client-side fallback via bundled jsPDF
        this.exportClientPDF(includePhoto, filename);
    }

    /**
     * Client-side PDF generation using jsPDF
     */
    exportClientPDF(includePhoto = false, filename = 'pottery_profile_report.pdf') {
        if (!window.jspdf || !window.jspdf.jsPDF) {
            alert('jsPDF library not loaded. Falling back to PNG export.');
            this.exportPNG(300, false);
            return;
        }

        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF({
            orientation: 'landscape',
            unit: 'mm',
            format: 'a4'
        });

        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();

        // 1. Header
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(16);
        pdf.setTextColor(0, 0, 0);
        pdf.text('ARCHAEOLOGICAL CERAMIC PROFILE REPORT', pageWidth / 2, 16, { align: 'center' });

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(9);
        pdf.setTextColor(90, 90, 90);
        pdf.text('Technical Profile Drawing, Stance Alignment & Metric Reconstruction', pageWidth / 2, 22, { align: 'center' });

        // 2. Add Technical Drawing Image
        const canvas = this.getHighResCanvas(200, false);
        const imgData = canvas.toDataURL('image/jpeg', 0.95);

        const imgWidth = 190; // mm
        const imgHeight = (canvas.height / canvas.width) * imgWidth;
        const imgX = (pageWidth - imgWidth) / 2;
        const imgY = 28;

        pdf.addImage(imgData, 'JPEG', imgX, imgY, imgWidth, Math.min(imgHeight, 115));

        // 3. Metadata Table Block
        const tableY = 150;
        pdf.setDrawColor(180, 180, 180);
        pdf.setLineWidth(0.3);
        pdf.setFillColor(245, 245, 245);
        pdf.rect(20, tableY, pageWidth - 40, 32, 'FD');

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8);
        pdf.setTextColor(0, 0, 0);

        pdf.text('Sherd / Object ID:', 25, tableY + 7);
        pdf.text('Excavation / Site:', 25, tableY + 14);
        pdf.text('Vessel Class / Form:', 25, tableY + 21);
        pdf.text('Drawing Conventions:', 25, tableY + 28);

        pdf.setFont('helvetica', 'normal');
        pdf.text(`${this.state.sherdId || 'POT-001'}`, 60, tableY + 7);
        pdf.text(`${this.state.siteName || 'Excavation 2026'}`, 60, tableY + 14);
        pdf.text(`${this.state.vesselType || 'Ceramic Vessel'}`, 60, tableY + 21);
        pdf.text('Left: Inside Section (Wall Thickness) | Right: Outer View (Elevation Profile)', 60, tableY + 28);

        pdf.setFont('helvetica', 'bold');
        pdf.text('Rim Radius (R):', 160, tableY + 7);
        pdf.text('Rim Diameter (2R):', 160, tableY + 14);
        pdf.text('Wall Thickness:', 160, tableY + 21);
        pdf.text('Scale / Date:', 160, tableY + 28);

        pdf.setFont('helvetica', 'normal');
        pdf.text(`${this.state.rimRadiusCm || '9.0'} cm`, 195, tableY + 7);
        pdf.text(`${this.state.rimDiameterCm || '18.0'} cm`, 195, tableY + 14);
        pdf.text(`${this.state.thicknessMinMm || '4.5'} - ${this.state.thicknessMaxMm || '7.2'} mm`, 195, tableY + 21);
        pdf.text(`${this.drawingEngine.drawingScale === 1.0 ? '1:1' : '1:2'}  |  ${new Date().toLocaleDateString()}`, 195, tableY + 28);

        // 4. Save
        pdf.save(filename);
    }

    triggerDownload(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

window.ExportManager = ExportManager;
