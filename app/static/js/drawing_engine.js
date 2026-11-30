/**
 * drawing_engine.js - Archaeological Technical Drawing Engine
 * Constructs:
 * 1. Centerline (Axis of symmetry)
 * 2. Top Rim Line (Horizontal diameter 2R)
 * 3. Left View: Section profile showing wall thickness (filled in solid black or hatched)
 * 4. Right View: Exterior outline / elevation view (mirrored exterior profile)
 * 5. Exterior Details: Grooves, carinations, painted bands, ribs
 * 6. Scale bar (5 cm / 10 cm alternating black/white blocks)
 * 7. Metadata title block
 * All rendered strictly in crisp black (#000000) on white (#ffffff)
 */

class DrawingEngine {
    constructor(canvas, state) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.state = state;

        // Tracing paths on the sherd (points in canvas coordinates)
        this.outerProfile = []; // Points along the exterior wall [top to bottom]
        this.innerProfile = []; // Points along the interior wall [bottom to top]
        this.rimLipPoints = []; // Top connecting lip
        this.breakPoints = [];  // Bottom break line

        // Drawing configuration
        this.fillType = 'solid'; // 'solid' black or 'hatched'
        this.lineWidth = 1.8;
        this.showCenterline = true;
        this.showRimLine = true;
        this.showScaleBar = true;
        this.showTitleBlock = true;
        this.drawingScale = 1.0; // 1:1 or 0.5 for 1:2

        // Exterior details on the right side
        // Array of detail objects: { type: 'horizontal_line', y: float, style: 'solid'|'dashed', label: string }
        this.exteriorDetails = [];

        // Interactive tracing state
        this.activeTraceMode = null; // 'outer', 'inner', 'detail', 'select'
        this.selectedPoint = null;
    }

    /**
     * Clear all drawn profiles
     */
    reset() {
        this.outerProfile = [];
        this.innerProfile = [];
        this.rimLipPoints = [];
        this.breakPoints = [];
        this.exteriorDetails = [];
        this.activeTraceMode = null;
        this.selectedPoint = null;
    }

    /**
     * Auto-generate a closed section from outer and inner profiles
     */
    getClosedSectionPolygon() {
        if (this.outerProfile.length < 2) return [];

        const poly = [...this.outerProfile];

        // If break line exists, add it
        if (this.breakPoints.length > 0) {
            poly.push(...this.breakPoints);
        }

        // Add inner profile in reverse (from bottom up to rim)
        if (this.innerProfile.length > 0) {
            poly.push(...[...this.innerProfile].reverse());
        }

        // If rim lip points exist, add them
        if (this.rimLipPoints.length > 0) {
            poly.push(...this.rimLipPoints);
        }

        return poly;
    }

    /**
     * Render the pure archaeological pottery profile drawing on the provided canvas or context
     * Strictly in black (#000000) on white (#ffffff)
     */
    renderArchaeologicalDrawing(targetCtx = null, width = null, height = null) {
        const ctx = targetCtx || this.ctx;
        const w = width || this.canvas.width;
        const h = height || this.canvas.height;

        ctx.save();
        // Clear background to pure white
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);

        const pxPerMm = (this.state.pixelsPerMm || 2.0) * this.drawingScale;
        const pxPerCm = pxPerMm * 10;
        const rimRadiusPx = (this.state.rimRadiusCm || 9.0) * pxPerCm;

        // Position coordinates on the drawing sheet
        const centerX = w / 2;
        const rimY = 100; // Top rim baseline

        // If no profiles traced yet, draw helpful guide & placeholder
        if (this.outerProfile.length < 2) {
            this.drawEmptyState(ctx, centerX, rimY, rimRadiusPx, pxPerCm, w, h);
            ctx.restore();
            return;
        }

        // Align profile to stance:
        // Top-most outer point is at Y = rimY, X = centerX - rimRadiusPx
        const outerTop = this.outerProfile[0];
        const offsetX = (centerX - rimRadiusPx) - outerTop.x;
        const offsetY = rimY - outerTop.y;

        const transformPoint = (p) => ({
            x: p.x + offsetX,
            y: p.y + offsetY
        });

        // Compute transformed paths
        const tOuter = this.outerProfile.map(transformPoint);
        const tInner = this.innerProfile.map(transformPoint);
        const tBreak = this.breakPoints.map(transformPoint);
        const tLip = this.rimLipPoints.map(transformPoint);

        // Find max depth/height of sherd
        let maxDepthY = rimY;
        for (const p of tOuter) if (p.y > maxDepthY) maxDepthY = p.y;
        for (const p of tInner) if (p.y > maxDepthY) maxDepthY = p.y;

        // 1. Draw Centerline (Axis of symmetry)
        if (this.showCenterline) {
            ctx.beginPath();
            ctx.strokeStyle = '#000000';
            ctx.lineWidth = 1.0;
            ctx.setLineDash([12, 4, 3, 4]); // Dash-dot standard
            ctx.moveTo(centerX, rimY - 30);
            ctx.lineTo(centerX, maxDepthY + 40);
            ctx.stroke();
            ctx.setLineDash([]); // Reset
        }

        // 2. Draw Horizontal Rim Line
        if (this.showRimLine) {
            ctx.beginPath();
            ctx.strokeStyle = '#000000';
            ctx.lineWidth = 1.2;
            // Draw rim line across diameter from -R to +R
            ctx.moveTo(centerX - rimRadiusPx, rimY);
            ctx.lineTo(centerX + rimRadiusPx, rimY);
            ctx.stroke();

            // Center mark tick
            ctx.beginPath();
            ctx.moveTo(centerX, rimY - 6);
            ctx.lineTo(centerX, rimY + 6);
            ctx.stroke();
        }

        // 3. Draw LEFT VIEW: Wall Thickness Cross-Section
        // Construct closed section path
        const sectionPath = [...tOuter];
        if (tBreak.length > 0) {
            sectionPath.push(...tBreak);
        } else if (tInner.length > 0) {
            // Default break line connecting bottoms
            sectionPath.push({ x: tInner[tInner.length - 1].x, y: tInner[tInner.length - 1].y });
        }

        if (tInner.length > 0) {
            sectionPath.push(...[...tInner].reverse());
        }

        if (tLip.length > 0) {
            sectionPath.push(...tLip);
        } else {
            // Close back to top
            sectionPath.push(tOuter[0]);
        }

        // Fill section (Solid Black or Hatching)
        ctx.save();
        ctx.beginPath();
        if (sectionPath.length > 2) {
            ctx.moveTo(sectionPath[0].x, sectionPath[0].y);
            for (let i = 1; i < sectionPath.length; i++) {
                ctx.lineTo(sectionPath[i].x, sectionPath[i].y);
            }
            ctx.closePath();

            if (this.fillType === 'solid') {
                ctx.fillStyle = '#000000';
                ctx.fill();
            } else if (this.fillType === 'hatched') {
                // Clip to section and draw 45-degree diagonal hatching
                ctx.save();
                ctx.clip();
                ctx.strokeStyle = '#000000';
                ctx.lineWidth = 1.0;
                const hatchSpacing = 5;
                for (let hy = rimY - 200; hy < maxDepthY + 200; hy += hatchSpacing) {
                    ctx.beginPath();
                    ctx.moveTo(0, hy);
                    ctx.lineTo(w, hy + w);
                    ctx.stroke();
                }
                ctx.restore();
            }

            // Outline around section in solid black
            ctx.strokeStyle = '#000000';
            ctx.lineWidth = this.lineWidth;
            ctx.stroke();
        }
        ctx.restore();

        // 4. Draw RIGHT VIEW: Exterior Outline (Mirrored)
        ctx.beginPath();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = this.lineWidth;

        // Mirror exterior profile points: X_mirrored = centerX + (centerX - X)
        const mirroredOuter = tOuter.map(p => ({
            x: centerX + (centerX - p.x),
            y: p.y
        }));

        if (mirroredOuter.length > 1) {
            ctx.moveTo(mirroredOuter[0].x, mirroredOuter[0].y);
            for (let i = 1; i < mirroredOuter.length; i++) {
                ctx.lineTo(mirroredOuter[i].x, mirroredOuter[i].y);
            }
            ctx.stroke();
        }

        // Draw bottom termination / base line on right side
        if (mirroredOuter.length > 0) {
            const bottomPt = mirroredOuter[mirroredOuter.length - 1];
            ctx.beginPath();
            ctx.strokeStyle = '#000000';
            ctx.lineWidth = 1.0;
            ctx.moveTo(centerX, bottomPt.y);
            ctx.lineTo(bottomPt.x, bottomPt.y);
            ctx.stroke();
        }

        // 5. Draw Exterior Surface Details (Right Side)
        this.renderExteriorDetails(ctx, centerX, rimY, tOuter, mirroredOuter);

        // 6. Draw Scale Bar (5 cm or 10 cm)
        if (this.showScaleBar) {
            this.drawScaleBar(ctx, 40, h - 60, pxPerCm);
        }

        // 7. Draw Title Block / Metadata
        if (this.showTitleBlock) {
            this.drawTitleBlock(ctx, w - 240, h - 100);
        }

        ctx.restore();
    }

    renderExteriorDetails(ctx, centerX, rimY, tOuter, mirroredOuter) {
        ctx.save();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.0;

        // A. Manual detail lines
        for (const detail of this.exteriorDetails) {
            const y = detail.y + rimY;
            // Find intersection or span across right side
            // Span from centerline to mirrored exterior at this Y
            let rightX = centerX + 50;
            for (let i = 0; i < mirroredOuter.length - 1; i++) {
                const p1 = mirroredOuter[i];
                const p2 = mirroredOuter[i + 1];
                if ((y >= p1.y && y <= p2.y) || (y >= p2.y && y <= p1.y)) {
                    const ratio = Math.abs(p2.y - p1.y) > 0 ? (y - p1.y) / (p2.y - p1.y) : 0;
                    rightX = p1.x + ratio * (p2.x - p1.x);
                    break;
                }
            }

            ctx.beginPath();
            if (detail.style === 'dashed') {
                ctx.setLineDash([4, 4]);
            } else if (detail.style === 'dotted') {
                ctx.setLineDash([2, 3]);
            } else {
                ctx.setLineDash([]);
            }
            ctx.moveTo(centerX, y);
            ctx.lineTo(rightX, y);
            ctx.stroke();
            ctx.setLineDash([]);

            if (detail.label) {
                ctx.fillStyle = '#000000';
                ctx.font = '8px Inter, sans-serif';
                ctx.fillText(detail.label, rightX + 6, y + 3);
            }
        }

        // B. Automatic carination lines (detect inflection points on exterior)
        if (tOuter.length > 4) {
            for (let i = 2; i < tOuter.length - 2; i++) {
                const dx1 = tOuter[i].x - tOuter[i - 2].x;
                const dx2 = tOuter[i + 2].x - tOuter[i].x;
                // Significant curvature change (carination)
                if ((dx1 > 2 && dx2 < -2) || (dx1 < -2 && dx2 > 2)) {
                    const carY = tOuter[i].y;
                    const mirX = mirroredOuter[i] ? mirroredOuter[i].x : centerX + 40;
                    ctx.beginPath();
                    ctx.lineWidth = 0.8;
                    ctx.setLineDash([1, 2]); // Subtle dotted carination guide
                    ctx.moveTo(centerX, carY);
                    ctx.lineTo(mirX, carY);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    break;
                }
            }
        }

        ctx.restore();
    }

    drawScaleBar(ctx, x0, y0, pxPerCm) {
        ctx.save();
        const totalCm = 5;
        const barHeight = 8;

        for (let i = 0; i < totalCm; i++) {
            const bx = x0 + i * pxPerCm;
            ctx.fillStyle = (i % 2 === 0) ? '#000000' : '#ffffff';
            ctx.fillRect(bx, y0, pxPerCm, barHeight);
            ctx.strokeStyle = '#000000';
            ctx.lineWidth = 1.0;
            ctx.strokeRect(bx, y0, pxPerCm, barHeight);

            // Ticks and labels
            ctx.fillStyle = '#000000';
            ctx.font = '9px Inter, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`${i}`, bx, y0 + barHeight + 12);
        }

        ctx.fillText(`${totalCm} cm`, x0 + totalCm * pxPerCm, y0 + barHeight + 12);
        ctx.font = 'bold 9px Inter, system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`Scale ${this.drawingScale === 1.0 ? '1:1' : '1:2'}`, x0, y0 - 6);
        ctx.restore();
    }

    drawTitleBlock(ctx, x, y) {
        ctx.save();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.0;
        ctx.strokeRect(x, y, 220, 80);

        ctx.fillStyle = '#000000';
        ctx.font = 'bold 10px Inter, sans-serif';
        ctx.fillText(`ID: ${this.state.sherdId || 'POT-001'}`, x + 8, y + 16);

        ctx.font = '9px Inter, sans-serif';
        ctx.fillText(`Site: ${this.state.siteName || 'Excavation 2026'}`, x + 8, y + 30);
        ctx.fillText(`Rim Ø: ${this.state.rimDiameterCm || '18.0'} cm (R = ${this.state.rimRadiusCm || '9.0'} cm)`, x + 8, y + 44);
        ctx.fillText(`Wall Thickness: ${this.state.thicknessMinMm || '4.5'} - ${this.state.thicknessMaxMm || '7.2'} mm`, x + 8, y + 58);
        ctx.fillText(`Drawing: Left Section | Right Elevation`, x + 8, y + 72);
        ctx.restore();
    }

    drawEmptyState(ctx, cx, rimY, rimRadiusPx, pxPerCm, w, h) {
        ctx.save();
        // Draw sample preview / placeholder axes
        ctx.beginPath();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.0;
        ctx.setLineDash([8, 4]);
        ctx.moveTo(cx, rimY - 20);
        ctx.lineTo(cx, rimY + 240);
        ctx.moveTo(cx - rimRadiusPx, rimY);
        ctx.lineTo(cx + rimRadiusPx, rimY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Informative guidance
        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 13px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ARCHAEOLOGICAL POTTERY PROFILE DRAWING', cx, rimY + 80);
        ctx.font = '11px Inter, sans-serif';
        ctx.fillText('Trace the outer and inner contours on the sherd image to generate', cx, rimY + 105);
        ctx.fillText('the Left Section (wall thickness) & Right Elevation (exterior outline).', cx, rimY + 125);

        // Preview diagram outlines
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cx - rimRadiusPx, rimY, 20, 100);
        ctx.strokeRect(cx + rimRadiusPx - 20, rimY, 20, 100);

        ctx.fillText('Left: Inside Section', cx - rimRadiusPx / 2, rimY + 160);
        ctx.fillText('Right: Outer Elevation', cx + rimRadiusPx / 2, rimY + 160);

        if (this.showScaleBar) {
            this.drawScaleBar(ctx, 40, h - 60, pxPerCm);
        }
        ctx.restore();
    }
}

window.DrawingEngine = DrawingEngine;
