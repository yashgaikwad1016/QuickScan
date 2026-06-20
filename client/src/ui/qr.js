import QRCode from 'qrcode';
import { generateKey, exportKey } from '../core/crypto.js';

export class QRGenerator {
  /**
   * @param {HTMLCanvasElement} canvasElement - Canvas to render the QR code on
   * @param {SVGCircleElement} ringElement - SVG circle element representing the countdown ring
   * @param {number} durationSeconds - Expiration duration of the QR code in seconds (default 90)
   */
  constructor(canvasElement, ringElement, durationSeconds = 90) {
    this.canvas = canvasElement;
    this.ring = ringElement;
    this.duration = durationSeconds * 1000; // to ms
    this.timer = null;
    this.animationFrame = null;
    this.startTime = null;
    
    // Circumference of the SVG circle: 2 * PI * radius
    // Since our SVG circle has radius 120, circumference is 2 * Math.PI * 120 ≈ 753.98
    this.ringCircumference = 2 * Math.PI * 120;
    
    // Set initial dasharray attributes
    if (this.ring) {
      this.ring.style.strokeDasharray = `${this.ringCircumference}`;
      this.ring.style.strokeDashoffset = '0';
    }
  }

  /**
   * Generates a new session and renders the QR code
   * @param {string} wsUrl - WebSocket server URL
   * @param {Function} onSessionCreated - Callback triggered when the session is generated
   * @param {Function} onTimeout - Callback triggered when the QR expires
   */
  async generate(wsUrl, onSessionCreated, onTimeout) {
    this.stop(); // Stop any existing animations / timers

    try {
      // 1. Generate unique room ID (8 hex chars)
      const roomBytes = new Uint8Array(4);
      crypto.getRandomValues(roomBytes);
      const roomId = Array.from(roomBytes).map(b => b.toString(16).padStart(2, '0')).join('');

      // 2. Generate and export AES-GCM Key
      const keyObj = await generateKey();
      const base64Key = await exportKey(keyObj);

      // 3. Create compressed JSON payload to keep QR small and fast to scan
      // r: room, k: key, w: ws url
      const qrPayload = JSON.stringify({
        r: roomId,
        k: base64Key,
        w: wsUrl
      });

      // 4. Render QR code to Canvas
      // Dark slate background for QR, cyan/purple styling matching design system
      await QRCode.toCanvas(this.canvas, qrPayload, {
        width: 220,
        margin: 1,
        color: {
          dark: '#0a0a0f', // Near-black background for contrast with phone camera
          light: '#ffffff' // Crisp white background for maximum scannability
        },
        errorCorrectionLevel: 'M' // Medium error correction allows slight camera distortion
      });

      if (onSessionCreated) {
        onSessionCreated(roomId, keyObj);
      }

      // 5. Start the countdown ring animation
      this.startCountdown(onTimeout);

    } catch (err) {
      console.error('QRGenerator: Failed to generate session QR:', err);
    }
  }

  startCountdown(onTimeout) {
    this.startTime = Date.now();
    
    if (this.ring) {
      this.ring.classList.remove('expired', 'connected');
      this.ring.style.strokeDashoffset = '0';
    }

    const updateRing = () => {
      const elapsed = Date.now() - this.startTime;
      const progress = Math.min(elapsed / this.duration, 1);
      
      // Update SVG ring offset
      if (this.ring) {
        const offset = progress * this.ringCircumference;
        this.ring.style.strokeDashoffset = `${offset}`;
      }

      if (progress < 1) {
        this.animationFrame = requestAnimationFrame(updateRing);
      } else {
        // Expired!
        console.log('QR Code expired.');
        if (this.ring) {
          this.ring.classList.add('expired');
        }
        if (onTimeout) {
          onTimeout();
        }
      }
    };

    this.animationFrame = requestAnimationFrame(updateRing);
  }

  /**
   * Freezes the countdown ring (call when peer connects)
   */
  freeze() {
    this.stopAnimationsOnly();
    if (this.ring) {
      this.ring.classList.add('connected');
      this.ring.style.strokeDashoffset = '0';
    }
  }

  stopAnimationsOnly() {
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = null;
    }
  }

  stop() {
    this.stopAnimationsOnly();
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
