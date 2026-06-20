import jsQR from 'jsqr';

export class QRScanner {
  /**
   * @param {HTMLVideoElement} videoElement - The HTML video element to render the camera stream
   * @param {HTMLDivElement} containerElement - Optional container element for dimensions
   */
  constructor(videoElement, containerElement = null) {
    this.video = videoElement;
    this.container = containerElement;
    this.stream = null;
    this.animationFrame = null;
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.isScanning = false;
  }

  /**
   * Starts the camera scan loop
   * @param {Function} onSuccess - Callback when a QR code is successfully scanned: (parsedPayload)
   * @param {Function} onError - Callback on camera initialization error: (error)
   */
  async start(onSuccess, onError) {
    if (this.isScanning) return;
    this.isScanning = true;

    try {
      console.log('Scanner: Requesting back camera access...');
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment', // Request back-facing camera
          width: { ideal: 640 },
          height: { ideal: 640 }
        },
        audio: false
      });

      this.video.srcObject = this.stream;
      this.video.setAttribute('playsinline', 'true'); // Required for iOS Safari
      
      // Wait for metadata to load so we know video dimensions
      this.video.onloadedmetadata = () => {
        this.video.play().catch(err => {
          console.error('Scanner: Error playing video:', err);
          if (onError) onError(err);
        });
        
        console.log(`Scanner: Video started (${this.video.videoWidth}x${this.video.videoHeight})`);
        this.scanLoop(onSuccess);
      };

    } catch (err) {
      console.error('Scanner: Camera permission or source error:', err);
      this.isScanning = false;
      if (onError) onError(err);
    }
  }

  scanLoop(onSuccess) {
    if (!this.isScanning) return;

    if (this.video.readyState === this.video.HAVE_ENOUGH_DATA) {
      const width = this.video.videoWidth;
      const height = this.video.videoHeight;
      
      this.canvas.width = width;
      this.canvas.height = height;
      
      // Draw video frame to off-screen canvas
      this.ctx.drawImage(this.video, 0, 0, width, height);
      
      // Get pixels and scan
      const imageData = this.ctx.getImageData(0, 0, width, height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'dontInvert'
      });

      if (code) {
        console.log('Scanner: QR code detected:', code.data);
        try {
          const payload = JSON.parse(code.data);
          
          // Verify that it is a QRDrop payload (contains r, k, w)
          if (payload && payload.r && payload.k && payload.w) {
            console.log('Scanner: Valid QRDrop payload found.');
            this.stop();
            if (onSuccess) {
              onSuccess({
                room: payload.r,
                key: payload.k,
                ws: payload.w
              });
            }
            return; // Exit loop on success
          }
        } catch (e) {
          // Not a valid JSON payload for our app, keep scanning
          console.debug('Scanner: Found QR but not a valid QRDrop payload:', e);
        }
      }
    }

    this.animationFrame = requestAnimationFrame(() => this.scanLoop(onSuccess));
  }

  /**
   * Stops the camera scan and releases resource locks
   */
  stop() {
    this.isScanning = false;

    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = null;
    }

    if (this.stream) {
      console.log('Scanner: Releasing camera stream...');
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }

    if (this.video) {
      this.video.srcObject = null;
    }
  }
}
