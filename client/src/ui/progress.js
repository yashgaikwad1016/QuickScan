import { formatBytes } from './dropzone.js';

export class ProgressTracker {
  /**
   * @param {HTMLDivElement} titleEl - Element containing the current active file name
   * @param {HTMLSpanElement} percentEl - Element for showing percent text
   * @param {HTMLDivElement} barFillEl - Progress bar fill element
   * @param {HTMLSpanElement} speedEl - Element for transfer speed display
   * @param {HTMLSpanElement} etaEl - Element for ETA display
   * @param {HTMLDivElement} cardContainerEl - The outer card to apply teleport animation class on complete
   */
  constructor(titleEl, percentEl, barFillEl, speedEl, etaEl, cardContainerEl = null) {
    this.title = titleEl;
    this.percent = percentEl;
    this.barFill = barFillEl;
    this.speed = speedEl;
    this.eta = etaEl;
    this.cardContainer = cardContainerEl;
    
    this.startTime = null;
    this.lastTime = null;
    this.lastBytes = 0;
  }

  /**
   * Resets timer states and configures active file name
   */
  start(fileName) {
    if (this.title) this.title.innerText = fileName;
    if (this.percent) this.percent.innerText = '0%';
    if (this.barFill) this.barFill.style.width = '0%';
    if (this.speed) this.speed.innerText = 'Calculating...';
    if (this.eta) this.eta.innerText = '--:--';
    
    this.startTime = Date.now();
    this.lastTime = this.startTime;
    this.lastBytes = 0;
  }

  /**
   * Updates UI progress states, speed, and time estimations
   */
  update(bytesTransferred, totalBytes) {
    const now = Date.now();
    const percentNum = Math.floor((bytesTransferred / totalBytes) * 100);
    
    if (this.percent) this.percent.innerText = `${percentNum}%`;
    if (this.barFill) this.barFill.style.width = `${percentNum}%`;

    // Speed calculation every 200ms to avoid flickering jitter
    const timeDelta = now - this.lastTime;
    if (timeDelta >= 200 || bytesTransferred === totalBytes) {
      const byteDelta = bytesTransferred - this.lastBytes;
      
      // Bytes per millisecond * 1000 = Bytes per second
      const speedBps = (byteDelta / timeDelta) * 1000;
      
      if (this.speed) {
        this.speed.innerText = `${formatBytes(speedBps)}/s`;
      }

      // Estimate remaining time
      if (speedBps > 0) {
        const remainingBytes = totalBytes - bytesTransferred;
        const etaSeconds = Math.ceil(remainingBytes / speedBps);
        
        if (this.eta) {
          if (etaSeconds === 0) {
            this.eta.innerText = 'Done';
          } else {
            const mins = Math.floor(etaSeconds / 60);
            const secs = etaSeconds % 60;
            this.eta.innerText = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
          }
        }
      }

      this.lastTime = now;
      this.lastBytes = bytesTransferred;
    }
  }

  /**
   * Triggers the beautiful completion teleport effects
   */
  complete() {
    if (this.percent) this.percent.innerText = '100%';
    if (this.barFill) this.barFill.style.width = '100%';
    if (this.speed) this.speed.innerText = 'Finished';
    if (this.eta) this.eta.innerText = 'Done';

    if (this.cardContainer) {
      triggerTeleportParticles(this.cardContainer);
    }
  }
}

/**
 * Satisfying visual particle spray and scale pulse
 */
export function triggerTeleportParticles(element) {
  if (!element) return;
  const rect = element.getBoundingClientRect();
  const numParticles = 35;
  
  // Position coordinates relative to screen
  const originX = rect.left + rect.width / 2;
  const originY = rect.top + rect.height / 2;

  for (let i = 0; i < numParticles; i++) {
    const particle = document.createElement('div');
    particle.className = 'particle';

    const size = Math.random() * 8 + 4; // 4px to 12px
    particle.style.width = `${size}px`;
    particle.style.height = `${size}px`;
    
    // Gradient matching colors: Green (success) or Cyan (accent)
    particle.style.backgroundColor = Math.random() > 0.4 ? '#10b981' : '#06b6d4';
    
    particle.style.left = `${originX}px`;
    particle.style.top = `${originY}px`;
    particle.style.position = 'fixed';
    particle.style.zIndex = '9999';
    
    // Spread math
    const angle = Math.random() * Math.PI * 2;
    const distance = Math.random() * 160 + 60;
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance;
    
    particle.style.setProperty('--dx', `${dx}px`);
    particle.style.setProperty('--dy', `${dy}px`);
    
    document.body.appendChild(particle);
    
    // Cleanup particle DOM node
    setTimeout(() => {
      particle.remove();
    }, 800);
  }
  
  // Glow-pulse container
  element.classList.add('teleport-active');
  setTimeout(() => {
    element.classList.remove('teleport-active');
  }, 600);
}
