/**
 * camera.js - Webcam / Device Camera Controller and Flat Scanner Import Manager
 */

class CameraManager {
    constructor(state, onFrameCaptured) {
        this.state = state;
        this.onFrameCaptured = onFrameCaptured;

        this.videoStream = null;
        this.videoElement = document.createElement('video');
        this.videoElement.autoplay = true;
        this.videoElement.playsInline = true;

        this.availableDevices = [];
        this.selectedDeviceId = null;
        this.isStreaming = false;

        // Scanner preset DPIs
        this.dpiPresets = {
            '150': 5.9055,  // px/mm
            '300': 11.811,  // px/mm (Standard flatbed scanner)
            '600': 23.622,  // px/mm (High-res scanner)
            'custom': 2.0   // user-calibrated
        };
    }

    /**
     * Enumerate available cameras
     */
    async getCameras() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
            console.warn('MediaDevices API not available.');
            return [];
        }

        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            this.availableDevices = devices.filter(d => d.kind === 'videoinput');
            return this.availableDevices;
        } catch (e) {
            console.error('Error enumerating cameras:', e);
            return [];
        }
    }

    /**
     * Start live video stream
     */
    async startCamera(deviceId = null, width = 1920, height = 1080) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error('Camera access is not supported by your browser.');
        }

        this.stopCamera();

        const constraints = {
            video: {
                deviceId: deviceId ? { exact: deviceId } : undefined,
                width: { ideal: width },
                height: { ideal: height },
                facingMode: deviceId ? undefined : { ideal: 'environment' } // Prefer rear/document camera
            },
            audio: false
        };

        try {
            this.videoStream = await navigator.mediaDevices.getUserMedia(constraints);
            this.videoElement.srcObject = this.videoStream;
            await this.videoElement.play();
            this.isStreaming = true;
            this.selectedDeviceId = deviceId;
            return this.videoElement;
        } catch (e) {
            console.error('Failed to start camera:', e);
            throw e;
        }
    }

    /**
     * Stop active stream
     */
    stopCamera() {
        if (this.videoStream) {
            this.videoStream.getTracks().forEach(track => track.stop());
            this.videoStream = null;
            this.isStreaming = false;
        }
    }

    /**
     * Capture current frame from webcam
     */
    captureSnapshot() {
        if (!this.isStreaming || !this.videoElement.videoWidth) {
            return null;
        }

        const canvas = document.createElement('canvas');
        canvas.width = this.videoElement.videoWidth;
        canvas.height = this.videoElement.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(this.videoElement, 0, 0);

        const img = new Image();
        img.onload = () => {
            if (this.onFrameCaptured) {
                this.onFrameCaptured(img);
            }
        };

        img.src = canvas.toDataURL('image/png');
        return img;
    }

    /**
     * Handle flatbed scanner or local file upload
     */
    handleFileUpload(file, callback) {
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                if (callback) callback(img);
                if (this.onFrameCaptured) this.onFrameCaptured(img);
            };
            img.src = e.target.result;
        };

        if (file.type.startsWith('image/')) {
            reader.readAsDataURL(file);
        } else {
            alert('Please select an image file (PNG, JPG, TIFF, WebP).');
        }
    }

    /**
     * Load built-in archaeological sample sherd
     */
    loadSampleSherd(sampleIndex, callback) {
        let src = null;
        if (window.POTTERY_ASSETS) {
            if (sampleIndex === 0) src = window.POTTERY_ASSETS.sample1;
            else if (sampleIndex === 1) src = window.POTTERY_ASSETS.sample2;
            else if (sampleIndex === 2) src = window.POTTERY_ASSETS.sample3;
        }

        if (!src) {
            const samplePaths = [
                'static/assets/sample_sherd_1.png',
                'static/assets/sample_sherd_2.png',
                'static/assets/sample_sherd_3.png'
            ];
            src = samplePaths[sampleIndex] || samplePaths[0];
        }

        const img = new Image();
        img.onload = () => {
            // Sample image default calibration: 20 pixels = 1 cm (2.0 px/mm)
            this.state.pixelsPerMm = 2.0;

            if (sampleIndex === 0) {
                this.state.sherdId = 'SHERD-BOWL-01';
                this.state.vesselType = 'Carinated Red-Slip Bowl';
                this.state.rimRadiusCm = 9.0;
                this.state.rimDiameterCm = 18.0;
                this.state.thicknessMinMm = 4.8;
                this.state.thicknessMaxMm = 7.5;
            } else if (sampleIndex === 1) {
                this.state.sherdId = 'SHERD-JAR-02';
                this.state.vesselType = 'Storage Jar with Grooved Neck';
                this.state.rimRadiusCm = 12.0;
                this.state.rimDiameterCm = 24.0;
                this.state.thicknessMinMm = 7.0;
                this.state.thicknessMaxMm = 11.5;
            } else {
                this.state.sherdId = 'SHERD-BEAKER-03';
                this.state.vesselType = 'Fine Ware Drinking Beaker';
                this.state.rimRadiusCm = 5.0;
                this.state.rimDiameterCm = 10.0;
                this.state.thicknessMinMm = 3.2;
                this.state.thicknessMaxMm = 4.5;
            }

            if (callback) callback(img);
            if (this.onFrameCaptured) this.onFrameCaptured(img);
        };

        img.onerror = (e) => {
            console.error('Failed to load sample sherd image:', src, e);
            // Fallback: draw an in-memory synthetic sherd canvas
            const fallbackCanvas = document.createElement('canvas');
            fallbackCanvas.width = 800;
            fallbackCanvas.height = 600;
            const fCtx = fallbackCanvas.getContext('2d');
            fCtx.fillStyle = '#f5f5f2';
            fCtx.fillRect(0, 0, 800, 600);
            fCtx.fillStyle = '#b45309';
            fCtx.beginPath();
            fCtx.arc(350, 200, 80, 0, Math.PI);
            fCtx.fill();
            const fallbackImg = new Image();
            fallbackImg.onload = () => {
                if (callback) callback(fallbackImg);
                if (this.onFrameCaptured) this.onFrameCaptured(fallbackImg);
            };
            fallbackImg.src = fallbackCanvas.toDataURL();
        };

        img.src = src;
    }
}

window.CameraManager = CameraManager;
