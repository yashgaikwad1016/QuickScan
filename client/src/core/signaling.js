import { encryptMessage, decryptMessage } from './crypto.js';

export class SignalingClient {
  constructor(wsUrl, roomId, cryptoKey) {
    this.wsUrl = wsUrl;
    this.roomId = roomId;
    this.cryptoKey = cryptoKey;
    this.ws = null;
    this.listeners = {};
    this.isConnected = false;
  }

  connect() {
    return new Promise((resolve, reject) => {
      console.log(`Connecting to signaling server at: ${this.wsUrl}`);
      this.ws = new WebSocket(this.wsUrl);

      this.ws.onopen = () => {
        this.isConnected = true;
        console.log('Connected to signaling server. Joining room:', this.roomId);
        // Join room (plain text, so server can route)
        this.ws.send(JSON.stringify({ type: 'join', room: this.roomId }));
        this.trigger('open');
        resolve();
      };

      this.ws.onmessage = async (event) => {
        try {
          const rawData = JSON.parse(event.data);

          // Handle system messages (e.g. peer connected / peer disconnected)
          if (rawData.type === 'peer-joined') {
            console.log('Signaling: Peer joined the room.');
            this.trigger('peer-joined');
            return;
          }
          if (rawData.type === 'peer-left') {
            console.log('Signaling: Peer left the room.');
            this.trigger('peer-left');
            return;
          }

          // Handle signaling messages (should be encrypted)
          if (rawData.type === 'signal' && rawData.data) {
            if (!this.cryptoKey) {
              console.warn('Received encrypted signal but cryptoKey is not set yet.');
              return;
            }
            try {
              const decrypted = await decryptMessage(this.cryptoKey, rawData.data);
              console.log('Signaling: Decrypted incoming signal:', decrypted.type);
              this.trigger('signal', decrypted);
            } catch (decryptionError) {
              console.error('Signaling: Failed to decrypt message:', decryptionError);
            }
          }
        } catch (err) {
          console.error('Signaling: Error parsing message from WebSocket:', err);
        }
      };

      this.ws.onerror = (error) => {
        console.error('Signaling WebSocket error:', error);
        this.trigger('error', error);
        reject(error);
      };

      this.ws.onclose = (event) => {
        this.isConnected = false;
        console.log('Signaling connection closed:', event.reason);
        this.trigger('close', event);
      };
    });
  }

  /**
   * Send an encrypted signaling message to the peer
   */
  async sendSignal(msgObject) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      console.warn('Cannot send signal, WebSocket is not open.');
      return;
    }

    if (!this.cryptoKey) {
      throw new Error('Encryption key must be set before sending encrypted signaling messages.');
    }

    console.log('Signaling: Encrypting and sending signal:', msgObject.type);
    const encrypted = await encryptMessage(this.cryptoKey, msgObject);
    
    this.ws.send(JSON.stringify({
      type: 'signal',
      data: encrypted
    }));
  }

  /**
   * Register event listener
   */
  on(event, callback) {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(callback);
  }

  /**
   * Trigger registered event listeners
   */
  trigger(event, data) {
    if (this.listeners[event]) {
      this.listeners[event].forEach(callback => {
        try {
          callback(data);
        } catch (e) {
          console.error(`Error in signaling listener for ${event}:`, e);
        }
      });
    }
  }

  close() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
