/**
 * thickness.js - Caliper Measurement Tool for Pottery Wall Thickness
 */

class ThicknessManager {
    constructor(canvas, state) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.state = state;

        this.measurements = [];
        this.isMeasuring = false;
        this.currentPoints = [];
        this.selectedCategory = 'Rim Lip';
    }

    startMeasurement(category = 'Body Wall') {
        this.isMeasuring = true;
        this.selectedCategory = category;
        this.currentPoints = [];
    }

    cancelMeasurement() {
        this.isMeasuring = false;
        this.currentPoints = [];
    }

    addPoint(x, y) {
        if (!this.isMeasuring) return null;

        this.currentPoints.push({ x, y });

        if (this.currentPoints.length === 2) {
            const p1 = this.currentPoints[0];
            const p2 = this.currentPoints[1];

            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const distPx = Math.sqrt(dx * dx + dy * dy);

            const pxPerMm = this.state.pixelsPerMm || 2.0;
            const thicknessMm = Math.round((distPx / pxPerMm) * 10) / 10;

            const record = {
                id: Date.now(),
                category: this.selectedCategory,
                p1,
                p2,
                distPx,
                thicknessMm
            };

            this.measurements.push(record);
            this.updateSummary();

            this.isMeasuring = false;
            this.currentPoints = [];
            return record;
        }

        return null;
    }

    removeMeasurement(id) {
        this.measurements = this.measurements.filter(m => m.id !== id);
        this.updateSummary();
    }

    clearAll() {
        this.measurements = [];
        this.currentPoints = [];
        this.isMeasuring = false;
        this.updateSummary();
    }

    updateSummary() {
        if (this.measurements.length === 0) {
            this.state.thicknessMinMm = 0;
            this.state.thicknessMaxMm = 0;
            this.state.thicknessAvgMm = 0;
            return;
        }

        const values = this.measurements.map(m => m.thicknessMm);
        this.state.thicknessMinMm = Math.min(...values);
        this.state.thicknessMaxMm = Math.max(...values);
        const sum = values.reduce((a, b) => a + b, 0);
        this.state.thicknessAvgMm = Math.round((sum / values.length) * 10) / 10;
    }

    /**
     * Draw caliper dimension lines, ticks, and thickness badges
     */
    draw() {
        const ctx = this.ctx;
        ctx.save();

        // 1. Draw ongoing measurement point
        if (this.isMeasuring && this.currentPoints.length === 1) {
            const pt = this.currentPoints[0];
            ctx.fillStyle = '#10b981';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#10b981';
            ctx.font = 'bold 11px Inter, sans-serif';
            ctx.fillText('Click opposite wall...', pt.x + 10, pt.y - 10);
        }

        // 2. Draw existing caliper measurements
        for (const m of this.measurements) {
            const { p1, p2, thicknessMm, category } = m;

            // Draw line connecting points
            ctx.beginPath();
            ctx.strokeStyle = '#059669';
            ctx.lineWidth = 2;
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();

            // End points (caliper jaws)
            this.drawCaliperJaw(ctx, p1, p2);
            this.drawCaliperJaw(ctx, p2, p1);

            // Midpoint badge
            const midX = (p1.x + p2.x) / 2;
            const midY = (p1.y + p2.y) / 2;

            ctx.save();
            ctx.fillStyle = '#059669';
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') {
                ctx.roundRect(midX - 35, midY - 12, 70, 22, 4);
            } else {
                ctx.rect(midX - 35, midY - 12, 70, 22);
            }
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 10px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`${thicknessMm} mm`, midX, midY + 3);
            ctx.restore();
        }

        ctx.restore();
    }

    drawCaliperJaw(ctx, pt, otherPt) {
        const dx = otherPt.x - pt.x;
        const dy = otherPt.y - pt.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len === 0) return;

        const perpX = (-dy / len) * 7;
        const perpY = (dx / len) * 7;

        ctx.beginPath();
        ctx.strokeStyle = '#059669';
        ctx.lineWidth = 2.5;
        ctx.moveTo(pt.x - perpX, pt.y - perpY);
        ctx.lineTo(pt.x + perpX, pt.y + perpY);
        ctx.stroke();

        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
        ctx.fill();
    }
}

window.ThicknessManager = ThicknessManager;
