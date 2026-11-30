/**
 * grid.js - Grid Frame, Stance Alignment, and Scale Calibration
 */

function safeRoundRect(ctx, x, y, w, h, r) {
    if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, w, h, r);
    } else {
        ctx.rect(x, y, w, h);
    }
}

class GridManager {
    constructor(canvas, state) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.state = state;

        // Grid configuration
        this.showGrid = true;
        this.gridSpacingMm = 10; // Default 10mm (1cm)
        this.gridColor = 'rgba(180, 190, 205, 0.45)';
        this.majorGridColor = 'rgba(100, 120, 160, 0.75)';
        this.subdivisionColor = 'rgba(210, 220, 235, 0.25)';
        this.showSubdivisions = true;

        // Stance line (horizontal rim alignment)
        this.showStanceLine = true;
        this.stanceLineY = 120; // in canvas pixels
        this.stanceColor = '#0084ff';

        // Auto-leveling state
        this.levelingPoints = [];
        this.isLevelingActive = false;
    }

    /**
     * Draw grid lines, millimeter ticks, and stance reference line
     */
    draw(transform) {
        if (!this.showGrid && !this.showStanceLine) return;

        const ctx = this.ctx;
        ctx.save();

        const width = this.canvas.width;
        const height = this.canvas.height;
        const pxPerMm = this.state.pixelsPerMm || 2.0;
        const spacingPx = this.gridSpacingMm * pxPerMm;

        // 1. Draw Grid
        if (this.showGrid && spacingPx > 5) {
            // Minor 1mm / 5mm grid if zoomed in enough
            if (this.showSubdivisions && spacingPx >= 30) {
                const minorSpacing = (this.gridSpacingMm === 10 ? 2 : 1) * pxPerMm;
                ctx.beginPath();
                ctx.strokeStyle = this.subdivisionColor;
                ctx.lineWidth = 0.5;

                for (let x = 0; x <= width; x += minorSpacing) {
                    ctx.moveTo(x, 0);
                    ctx.lineTo(x, height);
                }
                for (let y = 0; y <= height; y += minorSpacing) {
                    ctx.moveTo(0, y);
                    ctx.lineTo(width, y);
                }
                ctx.stroke();
            }

            // Major grid (e.g. 1cm)
            ctx.beginPath();
            ctx.strokeStyle = this.gridColor;
            ctx.lineWidth = 1.0;

            for (let x = 0; x <= width; x += spacingPx) {
                ctx.moveTo(x, 0);
                ctx.lineTo(x, height);
            }
            for (let y = 0; y <= height; y += spacingPx) {
                ctx.moveTo(0, y);
                ctx.lineTo(width, y);
            }
            ctx.stroke();

            // Coordinate labels / Ticks on axes
            ctx.fillStyle = '#6b7280';
            ctx.font = '9px Inter, system-ui, sans-serif';
            for (let x = 0; x <= width; x += spacingPx * 2) {
                const cm = Math.round((x / (pxPerMm * 10)) * 10) / 10;
                ctx.fillText(`${cm}cm`, x + 3, 12);
            }
            for (let y = spacingPx; y <= height; y += spacingPx * 2) {
                const cm = Math.round((y / (pxPerMm * 10)) * 10) / 10;
                ctx.fillText(`${cm}cm`, 3, y - 3);
            }
        }

        // 2. Draw Stance Line (Rim Horizontal Baseline)
        if (this.showStanceLine) {
            ctx.beginPath();
            ctx.strokeStyle = this.stanceColor;
            ctx.lineWidth = 2.0;
            ctx.setLineDash([8, 4]);
            ctx.moveTo(0, this.stanceLineY);
            ctx.lineTo(width, this.stanceLineY);
            ctx.stroke();
            ctx.setLineDash([]); // Reset dash

            // Stance label & indicator badges
            ctx.fillStyle = this.stanceColor;
            ctx.font = 'bold 11px Inter, system-ui, sans-serif';
            ctx.fillText('RIM STANCE PLANE (Horizontal Baseline)', 20, this.stanceLineY - 8);

            // Level bubble / spirit level indicator on stance line
            this.drawLevelBadge(ctx, width / 2, this.stanceLineY);
        }

        // 3. Draw Leveling Pick Points if user is clicking 2 points
        if (this.isLevelingActive && this.levelingPoints.length > 0) {
            ctx.fillStyle = '#ff4757';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            for (let i = 0; i < this.levelingPoints.length; i++) {
                const pt = this.levelingPoints[i];
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = '#ffffff';
                ctx.font = 'bold 10px sans-serif';
                ctx.fillText(`P${i + 1}`, pt.x - 6, pt.y - 10);
            }

            if (this.levelingPoints.length === 2) {
                ctx.beginPath();
                ctx.strokeStyle = '#ff4757';
                ctx.lineWidth = 2;
                ctx.setLineDash([4, 4]);
                ctx.moveTo(this.levelingPoints[0].x, this.levelingPoints[0].y);
                ctx.lineTo(this.levelingPoints[1].x, this.levelingPoints[1].y);
                ctx.stroke();
                ctx.setLineDash([]);
            }
        }

        ctx.restore();
    }

    drawLevelBadge(ctx, x, y) {
        const tilt = this.state.sherdRotation || 0;
        const isLevel = Math.abs(tilt % 360) < 0.2;

        ctx.save();
        ctx.fillStyle = isLevel ? 'rgba(34, 197, 94, 0.9)' : 'rgba(239, 68, 68, 0.9)';
        ctx.beginPath();
        safeRoundRect(ctx, x - 55, y - 24, 110, 18, 4);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px Inter, sans-serif';
        ctx.textAlign = 'center';
        const text = isLevel ? '✓ LEVEL (0.0°)' : `Tilt: ${tilt.toFixed(1)}°`;
        ctx.fillText(text, x, y - 11);
        ctx.restore();
    }

    startAutoLeveling() {
        this.isLevelingActive = true;
        this.levelingPoints = [];
    }

    cancelAutoLeveling() {
        this.isLevelingActive = false;
        this.levelingPoints = [];
    }

    addLevelingPoint(x, y) {
        if (!this.isLevelingActive) return null;

        this.levelingPoints.push({ x, y });
        if (this.levelingPoints.length === 2) {
            const p1 = this.levelingPoints[0];
            const p2 = this.levelingPoints[1];

            // Calculate angle with horizontal
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const angleRad = Math.atan2(dy, dx);
            const angleDeg = (angleRad * 180) / Math.PI;

            this.isLevelingActive = false;
            return {
                correctionAngle: -angleDeg,
                points: [p1, p2]
            };
        }
        return null;
    }
}

window.GridManager = GridManager;
