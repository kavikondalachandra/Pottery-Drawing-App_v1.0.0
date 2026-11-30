/**
 * app.js - Master Application Controller
 * Coordinates Workbench Canvas, Archaeological Drawing Canvas, Tools, and UI
 */

class PotteryApp {
    constructor() {
        // Core state
        this.state = {
            sherdId: 'POT-2026-001',
            siteName: 'Site Trench 4',
            vesselType: 'Carinated Red-Slip Bowl',
            pixelsPerMm: 2.0, // Default: 20 px = 1 cm
            rimRadiusCm: 9.0,
            rimDiameterCm: 18.0,
            thicknessMinMm: 4.8,
            thicknessMaxMm: 7.2,
            thicknessAvgMm: 6.0,
            sherdRotation: 0.0, // degrees
            zoom: 1.0,
            pan: { x: 0, y: 0 }
        };

        // Active tool and interaction mode
        this.currentStep = 1;
        this.activeTool = 'pan';
        this.viewMode = 'split'; // 'workbench', 'drawing', 'split'

        // History for undo/redo
        this.history = [];
        this.historyIndex = -1;

        // Canvases
        this.workbenchCanvas = document.getElementById('workbenchCanvas');
        this.wbCtx = this.workbenchCanvas.getContext('2d');

        this.drawingCanvas = document.getElementById('drawingCanvas');
        this.drCtx = this.drawingCanvas.getContext('2d');

        // Subsystems
        this.grid = new GridManager(this.workbenchCanvas, this.state);
        this.radiusChart = new RadiusChartManager(this.workbenchCanvas, this.state);
        this.thickness = new ThicknessManager(this.workbenchCanvas, this.state);
        this.drawing = new DrawingEngine(this.drawingCanvas, this.state);
        this.camera = new CameraManager(this.state, (img) => this.onImageLoaded(img));
        this.exporter = new ExportManager(this.drawing, this.state);

        // Loaded sherd image
        this.sherdImage = null;
        this.imageTransform = { x: 180, y: 20, scale: 1.0, rotation: 0 };

        // Interaction state
        this.isDragging = false;
        this.dragStart = { x: 0, y: 0 };

        // Bind events and initialize
        this.initEventListeners();
        this.resizeCanvases();
        window.addEventListener('resize', () => this.resizeCanvases());

        // Proactively load Sample Sherd 1
        this.camera.loadSampleSherd(0, (img) => {
            this.setupInitialSampleTracing();
            this.renderAll();
        });
    }

    setupInitialSampleTracing() {
        const ox = this.imageTransform.x;
        const oy = this.imageTransform.y;

        // Outer profile (relative to image location)
        this.drawing.outerProfile = [
            { x: ox + 350, y: oy + 100 },
            { x: ox + 353, y: oy + 130 },
            { x: ox + 368, y: oy + 180 }, // Carination point
            { x: ox + 360, y: oy + 230 },
            { x: ox + 335, y: oy + 300 }
        ];
        // Inner profile
        this.drawing.innerProfile = [
            { x: ox + 318, y: oy + 305 },
            { x: ox + 345, y: oy + 230 },
            { x: ox + 354, y: oy + 180 },
            { x: ox + 341, y: oy + 130 },
            { x: ox + 338, y: oy + 102 }
        ];
        // Rim lip connecting points
        this.drawing.rimLipPoints = [
            { x: ox + 344, y: oy + 98 },
            { x: ox + 350, y: oy + 100 }
        ];

        // Exterior carination detail
        this.drawing.exteriorDetails = [
            { y: 80, style: 'solid', label: 'Carination Ridge' }
        ];

        // Caliper measurements
        this.thickness.measurements = [
            { id: 1, category: 'Rim Lip', p1: { x: ox + 338, y: oy + 102 }, p2: { x: ox + 350, y: oy + 100 }, thicknessMm: 5.0 },
            { id: 2, category: 'Carination', p1: { x: ox + 354, y: oy + 180 }, p2: { x: ox + 368, y: oy + 180 }, thicknessMm: 7.0 },
            { id: 3, category: 'Lower Wall', p1: { x: ox + 318, y: oy + 305 }, p2: { x: ox + 335, y: oy + 300 }, thicknessMm: 6.2 }
        ];
        this.thickness.updateSummary();

        // Align radius chart origin with rim lip
        this.radiusChart.origin = {
            x: ox + 350,
            y: oy + 100
        };

        this.pushHistoryState();
    }

    resizeCanvases() {
        const wbContainer = document.getElementById('workbenchContainer');
        const drContainer = document.getElementById('drawingContainer');

        if (wbContainer && this.workbenchCanvas) {
            const w = wbContainer.clientWidth || 600;
            const h = Math.max((wbContainer.clientHeight || 500) - 34, 400);
            this.workbenchCanvas.width = Math.max(w, 400);
            this.workbenchCanvas.height = h;
        }

        if (drContainer && this.drawingCanvas) {
            const w = drContainer.clientWidth || 600;
            const h = Math.max((drContainer.clientHeight || 500) - 34, 400);
            this.drawingCanvas.width = Math.max(w, 400);
            this.drawingCanvas.height = h;
        }

        this.renderAll();
    }

    onImageLoaded(img) {
        this.sherdImage = img;
        this.state.sherdRotation = 0;
        this.imageTransform.rotation = 0;
        this.imageTransform.scale = 1.0;

        // Position image so that rim at y=100 in the sample image rests on the stance baseline
        const targetStanceY = this.grid.stanceLineY || 120;
        this.imageTransform.x = Math.max(10, (this.workbenchCanvas.width - img.width) / 2);
        this.imageTransform.y = targetStanceY - 100;

        this.renderAll();
    }

    setWorkflowStep(stepNum) {
        this.currentStep = stepNum;

        document.querySelectorAll('.step-btn').forEach((btn, idx) => {
            if (idx + 1 === stepNum) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });

        document.querySelectorAll('.step-tab-panel').forEach(panel => {
            panel.classList.remove('active');
        });
        const targetPanel = document.getElementById(`stepPanel${stepNum}`);
        if (targetPanel) targetPanel.classList.add('active');

        if (stepNum === 2) {
            this.grid.showGrid = true;
            this.grid.showStanceLine = true;
        } else if (stepNum === 3) {
            this.radiusChart.showOverlay = true;
            this.radiusChart.overlayMode = 'dynamic';
        } else if (stepNum === 4) {
            this.setActiveTool('caliper');
        } else if (stepNum === 5) {
            this.setActiveTool('traceOuter');
        } else if (stepNum === 6) {
            this.setViewMode('drawing');
        }

        this.updateUI();
        this.renderAll();
    }

    setActiveTool(toolName) {
        this.activeTool = toolName;

        document.querySelectorAll('.tool-btn').forEach(btn => {
            if (btn.dataset.tool === toolName) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });

        if (toolName === 'level') {
            this.grid.startAutoLeveling();
            this.showToast('Click 2 points along the rim lip to auto-level horizontally.');
        } else {
            this.grid.cancelAutoLeveling();
        }

        if (toolName === 'radius3pt') {
            this.radiusChart.start3PointFit();
            this.showToast('Click 3 points along the rim curvature.');
        } else {
            this.radiusChart.cancel3PointFit();
        }

        if (toolName === 'caliper') {
            this.thickness.startMeasurement();
            this.showToast('Click 2 points across the wall section to measure thickness.');
        } else {
            this.thickness.cancelMeasurement();
        }

        this.workbenchCanvas.style.cursor = (toolName === 'pan') ? 'grab' : 'crosshair';
        this.renderAll();
    }

    setViewMode(mode) {
        this.viewMode = mode;
        const wbCont = document.getElementById('workbenchContainer');
        const drCont = document.getElementById('drawingContainer');

        if (mode === 'workbench') {
            wbCont.style.display = 'block';
            wbCont.style.flex = '1';
            drCont.style.display = 'none';
        } else if (mode === 'drawing') {
            wbCont.style.display = 'none';
            drCont.style.display = 'block';
            drCont.style.flex = '1';
        } else { // 'split'
            wbCont.style.display = 'block';
            wbCont.style.flex = '1';
            drCont.style.display = 'block';
            drCont.style.flex = '1';
        }

        document.querySelectorAll('.view-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.view === mode);
        });

        setTimeout(() => this.resizeCanvases(), 50);
    }

    renderAll() {
        this.renderWorkbench();
        this.drawing.renderArchaeologicalDrawing();
    }

    renderWorkbench() {
        const ctx = this.wbCtx;
        const w = this.workbenchCanvas.width;
        const h = this.workbenchCanvas.height;

        ctx.save();
        ctx.clearRect(0, 0, w, h);

        // 1. Draw Sherd Image with transformation
        if (this.sherdImage) {
            ctx.save();
            const cx = this.imageTransform.x + (this.sherdImage.width * this.imageTransform.scale) / 2;
            const cy = this.imageTransform.y + (this.sherdImage.height * this.imageTransform.scale) / 2;

            ctx.translate(cx, cy);
            ctx.rotate((this.state.sherdRotation * Math.PI) / 180);
            ctx.scale(this.imageTransform.scale, this.imageTransform.scale);
            ctx.drawImage(
                this.sherdImage,
                -(this.sherdImage.width / 2),
                -(this.sherdImage.height / 2)
            );
            ctx.restore();
        }

        // 2. Draw Grid Frame & Stance Line
        this.grid.draw();

        // 3. Draw Radius Chart Overlay & 3-point fit
        this.radiusChart.draw();

        // 4. Draw Traced Profiles on the sherd
        this.drawTracedProfilesOnSherd(ctx);

        // 5. Draw Caliper Thickness Measurements
        this.thickness.draw();

        ctx.restore();
    }

    drawTracedProfilesOnSherd(ctx) {
        ctx.save();

        // Draw Outer Profile Path (Blue)
        if (this.drawing.outerProfile.length > 0) {
            ctx.beginPath();
            ctx.strokeStyle = '#2563eb';
            ctx.lineWidth = 2.5;
            ctx.moveTo(this.drawing.outerProfile[0].x, this.drawing.outerProfile[0].y);
            for (let i = 1; i < this.drawing.outerProfile.length; i++) {
                ctx.lineTo(this.drawing.outerProfile[i].x, this.drawing.outerProfile[i].y);
            }
            ctx.stroke();

            // Point dots
            for (const pt of this.drawing.outerProfile) {
                ctx.fillStyle = '#2563eb';
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Draw Inner Profile Path (Emerald)
        if (this.drawing.innerProfile.length > 0) {
            ctx.beginPath();
            ctx.strokeStyle = '#059669';
            ctx.lineWidth = 2.5;
            ctx.moveTo(this.drawing.innerProfile[0].x, this.drawing.innerProfile[0].y);
            for (let i = 1; i < this.drawing.innerProfile.length; i++) {
                ctx.lineTo(this.drawing.innerProfile[i].x, this.drawing.innerProfile[i].y);
            }
            ctx.stroke();

            for (const pt of this.drawing.innerProfile) {
                ctx.fillStyle = '#059669';
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Connecting Rim Lip
        if (this.drawing.rimLipPoints.length > 0) {
            ctx.beginPath();
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 2;
            ctx.moveTo(this.drawing.rimLipPoints[0].x, this.drawing.rimLipPoints[0].y);
            for (let i = 1; i < this.drawing.rimLipPoints.length; i++) {
                ctx.lineTo(this.drawing.rimLipPoints[i].x, this.drawing.rimLipPoints[i].y);
            }
            ctx.stroke();
        }

        ctx.restore();
    }

    handleWorkbenchClick(e) {
        const rect = this.workbenchCanvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        if (this.activeTool === 'level') {
            const res = this.grid.addLevelingPoint(x, y);
            if (res) {
                this.state.sherdRotation = Math.round(res.correctionAngle * 10) / 10;
                document.getElementById('rotationSlider').value = this.state.sherdRotation;
                document.getElementById('rotationValue').textContent = `${this.state.sherdRotation}°`;
                this.showToast(`Auto-leveled rim by ${this.state.sherdRotation.toFixed(1)}°`);
                this.pushHistoryState();
            }
            this.renderAll();
            return;
        }

        if (this.activeTool === 'radius3pt') {
            const fit = this.radiusChart.addFitPoint(x, y);
            if (fit) {
                document.getElementById('rimRadiusInput').value = fit.radiusCm;
                document.getElementById('rimRadiusSlider').value = fit.radiusCm;
                document.getElementById('rimDiameterDisplay').textContent = `${fit.diameterCm} cm`;
                this.showToast(`Fitted Rim Radius: ${fit.radiusCm} cm (Diameter: ${fit.diameterCm} cm)`);
                this.pushHistoryState();
            }
            this.renderAll();
            return;
        }

        if (this.activeTool === 'caliper') {
            const cat = document.getElementById('caliperCategorySelect').value || 'Body Wall';
            this.thickness.selectedCategory = cat;
            const record = this.thickness.addPoint(x, y);
            if (record) {
                this.updateThicknessUI();
                this.showToast(`Measured ${record.category}: ${record.thicknessMm} mm`);
                this.pushHistoryState();
            }
            this.renderAll();
            return;
        }

        if (this.activeTool === 'traceOuter') {
            this.drawing.outerProfile.push({ x, y });
            this.pushHistoryState();
            this.renderAll();
            return;
        }

        if (this.activeTool === 'traceInner') {
            this.drawing.innerProfile.push({ x, y });
            this.pushHistoryState();
            this.renderAll();
            return;
        }

        if (this.activeTool === 'detail') {
            const stanceY = this.grid.stanceLineY || 120;
            const relY = y - stanceY;
            this.drawing.exteriorDetails.push({
                y: relY,
                style: 'solid',
                label: `Detail @ ${Math.round(relY / ((this.state.pixelsPerMm || 2) * 10) * 10) / 10} cm`
            });
            this.pushHistoryState();
            this.renderAll();
            return;
        }
    }

    pushHistoryState() {
        const snapshot = {
            outerProfile: JSON.parse(JSON.stringify(this.drawing.outerProfile)),
            innerProfile: JSON.parse(JSON.stringify(this.drawing.innerProfile)),
            rimLipPoints: JSON.parse(JSON.stringify(this.drawing.rimLipPoints)),
            exteriorDetails: JSON.parse(JSON.stringify(this.drawing.exteriorDetails)),
            measurements: JSON.parse(JSON.stringify(this.thickness.measurements)),
            sherdRotation: this.state.sherdRotation,
            rimRadiusCm: this.state.rimRadiusCm,
            rimDiameterCm: this.state.rimDiameterCm
        };

        this.history = this.history.slice(0, this.historyIndex + 1);
        this.history.push(snapshot);
        this.historyIndex++;
    }

    undo() {
        if (this.historyIndex > 0) {
            this.historyIndex--;
            this.applyHistoryState(this.history[this.historyIndex]);
        }
    }

    redo() {
        if (this.historyIndex < this.history.length - 1) {
            this.historyIndex++;
            this.applyHistoryState(this.history[this.historyIndex]);
        }
    }

    applyHistoryState(snapshot) {
        if (!snapshot) return;
        this.drawing.outerProfile = JSON.parse(JSON.stringify(snapshot.outerProfile));
        this.drawing.innerProfile = JSON.parse(JSON.stringify(snapshot.innerProfile));
        this.drawing.rimLipPoints = JSON.parse(JSON.stringify(snapshot.rimLipPoints));
        this.drawing.exteriorDetails = JSON.parse(JSON.stringify(snapshot.exteriorDetails));
        this.thickness.measurements = JSON.parse(JSON.stringify(snapshot.measurements));
        this.thickness.updateSummary();
        this.state.sherdRotation = snapshot.sherdRotation;
        this.state.rimRadiusCm = snapshot.rimRadiusCm;
        this.state.rimDiameterCm = snapshot.rimDiameterCm;
        this.updateUI();
        this.renderAll();
    }

    updateUI() {
        document.getElementById('rotationSlider').value = this.state.sherdRotation;
        document.getElementById('rotationValue').textContent = `${this.state.sherdRotation.toFixed(1)}°`;

        document.getElementById('rimRadiusInput').value = this.state.rimRadiusCm;
        document.getElementById('rimRadiusSlider').value = this.state.rimRadiusCm;
        document.getElementById('rimDiameterDisplay').textContent = `${this.state.rimDiameterCm} cm`;

        this.updateThicknessUI();
    }

    updateThicknessUI() {
        document.getElementById('thicknessMinDisplay').textContent = `${this.state.thicknessMinMm || 0} mm`;
        document.getElementById('thicknessMaxDisplay').textContent = `${this.state.thicknessMaxMm || 0} mm`;
        document.getElementById('thicknessAvgDisplay').textContent = `${this.state.thicknessAvgMm || 0} mm`;

        const tbody = document.getElementById('thicknessTableBody');
        if (tbody) {
            tbody.innerHTML = '';
            for (const m of this.thickness.measurements) {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${m.category}</td>
                    <td><strong>${m.thicknessMm} mm</strong></td>
                    <td><button class="btn-xs-delete" data-id="${m.id}">✕</button></td>
                `;
                tbody.appendChild(tr);
            }
            tbody.querySelectorAll('.btn-xs-delete').forEach(btn => {
                btn.onclick = (e) => {
                    const id = parseInt(e.target.dataset.id);
                    this.thickness.removeMeasurement(id);
                    this.updateThicknessUI();
                    this.renderAll();
                };
            });
        }
    }

    showToast(msg) {
        const toast = document.getElementById('toastNotification');
        if (toast) {
            toast.textContent = msg;
            toast.classList.add('show');
            setTimeout(() => toast.classList.remove('show'), 3500);
        }
    }

    initEventListeners() {
        this.workbenchCanvas.addEventListener('mousedown', (e) => {
            if (this.activeTool === 'pan') {
                this.isDragging = true;
                this.dragStart = { x: e.clientX, y: e.clientY };
                this.workbenchCanvas.style.cursor = 'grabbing';
            } else {
                this.handleWorkbenchClick(e);
            }
        });

        window.addEventListener('mousemove', (e) => {
            if (this.isDragging && this.activeTool === 'pan') {
                const dx = e.clientX - this.dragStart.x;
                const dy = e.clientY - this.dragStart.y;
                this.imageTransform.x += dx;
                this.imageTransform.y += dy;

                // Move traced points and caliper points along with image pan
                for (const p of this.drawing.outerProfile) { p.x += dx; p.y += dy; }
                for (const p of this.drawing.innerProfile) { p.x += dx; p.y += dy; }
                for (const p of this.drawing.rimLipPoints) { p.x += dx; p.y += dy; }
                for (const m of this.thickness.measurements) {
                    m.p1.x += dx; m.p1.y += dy;
                    m.p2.x += dx; m.p2.y += dy;
                }
                this.radiusChart.origin.x += dx;
                this.radiusChart.origin.y += dy;

                this.dragStart = { x: e.clientX, y: e.clientY };
                this.renderAll();
            }
        });

        window.addEventListener('mouseup', () => {
            if (this.isDragging) {
                this.isDragging = false;
                if (this.activeTool === 'pan') {
                    this.workbenchCanvas.style.cursor = 'grab';
                }
            }
        });

        document.querySelectorAll('.step-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.setWorkflowStep(parseInt(btn.dataset.step));
            });
        });

        document.querySelectorAll('.view-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.setViewMode(btn.dataset.view);
            });
        });

        document.querySelectorAll('.tool-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.setActiveTool(btn.dataset.tool);
            });
        });

        const rotSlider = document.getElementById('rotationSlider');
        if (rotSlider) {
            rotSlider.addEventListener('input', (e) => {
                this.state.sherdRotation = parseFloat(e.target.value);
                document.getElementById('rotationValue').textContent = `${this.state.sherdRotation.toFixed(1)}°`;
                this.renderAll();
            });
        }
        document.querySelectorAll('.rot-step-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const step = parseFloat(btn.dataset.step);
                this.state.sherdRotation += step;
                this.state.sherdRotation = Math.round(this.state.sherdRotation * 10) / 10;
                document.getElementById('rotationSlider').value = this.state.sherdRotation;
                document.getElementById('rotationValue').textContent = `${this.state.sherdRotation.toFixed(1)}°`;
                this.renderAll();
            });
        });

        const rInput = document.getElementById('rimRadiusInput');
        const rSlider = document.getElementById('rimRadiusSlider');
        const updateRadius = (val) => {
            const r = Math.max(1.0, Math.min(30.0, parseFloat(val) || 9.0));
            this.state.rimRadiusCm = Math.round(r * 10) / 10;
            this.state.rimDiameterCm = Math.round((2 * r) * 10) / 10;
            rInput.value = this.state.rimRadiusCm;
            rSlider.value = this.state.rimRadiusCm;
            document.getElementById('rimDiameterDisplay').textContent = `${this.state.rimDiameterCm} cm`;
            this.renderAll();
        };

        if (rInput) rInput.addEventListener('change', (e) => updateRadius(e.target.value));
        if (rSlider) rSlider.addEventListener('input', (e) => updateRadius(e.target.value));

        document.querySelectorAll('.sample-sherd-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.sample);
                this.camera.loadSampleSherd(idx, () => {
                    this.setupInitialSampleTracing();
                    this.showToast(`Loaded Sample Sherd ${idx + 1}: ${this.state.vesselType}`);
                    this.updateUI();
                    this.renderAll();
                });
            });
        });

        const fileInput = document.getElementById('scannerFileInput');
        if (fileInput) {
            fileInput.addEventListener('change', (e) => {
                const file = e.target.files[0];
                if (file) {
                    this.camera.handleFileUpload(file, (img) => {
                        this.showToast(`Imported image: ${file.name}`);
                        this.renderAll();
                    });
                }
            });
        }

        const startCamBtn = document.getElementById('startCameraBtn');
        const snapBtn = document.getElementById('captureSnapshotBtn');
        const camModal = document.getElementById('cameraModal');
        const closeCamBtn = document.getElementById('closeCameraModalBtn');

        if (startCamBtn) {
            startCamBtn.addEventListener('click', async () => {
                try {
                    camModal.classList.add('show');
                    const video = await this.camera.startCamera();
                    const videoContainer = document.getElementById('cameraVideoContainer');
                    videoContainer.innerHTML = '';
                    videoContainer.appendChild(video);
                } catch (e) {
                    alert('Unable to access camera: ' + e.message);
                    camModal.classList.remove('show');
                }
            });
        }

        if (snapBtn) {
            snapBtn.addEventListener('click', () => {
                const frame = this.camera.captureSnapshot();
                if (frame) {
                    this.camera.stopCamera();
                    camModal.classList.remove('show');
                    this.showToast('Webcam frame captured successfully!');
                }
            });
        }

        if (closeCamBtn) {
            closeCamBtn.addEventListener('click', () => {
                this.camera.stopCamera();
                camModal.classList.remove('show');
            });
        }

        const toggleGrid = document.getElementById('toggleGridCheckbox');
        if (toggleGrid) {
            toggleGrid.addEventListener('change', (e) => {
                this.grid.showGrid = e.target.checked;
                this.renderAll();
            });
        }
        const toggleStance = document.getElementById('toggleStanceCheckbox');
        if (toggleStance) {
            toggleStance.addEventListener('change', (e) => {
                this.grid.showStanceLine = e.target.checked;
                this.renderAll();
            });
        }

        const toggleChart = document.getElementById('toggleChartOverlayCheckbox');
        if (toggleChart) {
            toggleChart.addEventListener('change', (e) => {
                this.radiusChart.showOverlay = e.target.checked;
                this.renderAll();
            });
        }
        const chartOpacity = document.getElementById('chartOpacitySlider');
        if (chartOpacity) {
            chartOpacity.addEventListener('input', (e) => {
                this.radiusChart.opacity = parseFloat(e.target.value);
                this.renderAll();
            });
        }

        document.querySelectorAll('input[name="sectionFill"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                this.drawing.fillType = e.target.value;
                this.renderAll();
            });
        });

        document.getElementById('exportJpgBtn').addEventListener('click', () => {
            this.exporter.exportJPG(300, `${this.state.sherdId}_profile.jpg`);
            this.showToast('Exported JPG (300 DPI publication quality)');
        });

        document.getElementById('exportPngBtn').addEventListener('click', () => {
            const transparent = document.getElementById('pngTransparentCheckbox')?.checked || false;
            this.exporter.exportPNG(300, transparent, `${this.state.sherdId}_profile.png`);
            this.showToast('Exported PNG');
        });

        document.getElementById('exportPdfBtn').addEventListener('click', () => {
            this.exporter.exportPDF(false, `${this.state.sherdId}_report.pdf`);
            this.showToast('Exported Publication PDF');
        });

        document.getElementById('undoBtn')?.addEventListener('click', () => this.undo());
        document.getElementById('redoBtn')?.addEventListener('click', () => this.redo());
        document.getElementById('clearTracingBtn')?.addEventListener('click', () => {
            if (confirm('Clear all traced profiles on this sherd?')) {
                this.drawing.reset();
                this.thickness.clearAll();
                this.pushHistoryState();
                this.renderAll();
            }
        });
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.app = new PotteryApp();
});
