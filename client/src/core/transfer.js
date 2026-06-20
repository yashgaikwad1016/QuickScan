import { encryptChunk, decryptChunk } from './crypto.js';

const CHUNK_SIZE = 16384; // 16 KB plaintext chunks — safe and fast for RTCDataChannel

/**
 * Sends a file over a WebRTC DataChannel with robust backpressure handling.
 * Each chunk is encrypted with AES-GCM using the session's shared key before
 * being sent, so file bytes are end-to-end encrypted (not just relying on
 * WebRTC's transport-level DTLS).
 * @param {RTCDataChannel} channel
 * @param {File} file
 * @param {Function} onProgress - (bytesSent, totalBytes)
 * @param {CryptoKey} cryptoKey - shared AES-GCM-256 key for this session
 */
export async function sendFile(channel, file, onProgress, cryptoKey) {
  console.log(`Transfer: Starting ${file.name} (${file.size} bytes)`);

  if (!cryptoKey) {
    throw new Error('sendFile: cryptoKey is required for end-to-end encrypted transfer.');
  }

  // 1. Send metadata frame first
  channel.send(JSON.stringify({
    type: 'meta',
    name: file.name,
    size: file.size,
    mimeType: file.type || 'application/octet-stream'
  }));

  const BUFFER_HIGH = 1024 * 1024;      // 1 MB — pause threshold
  const BUFFER_LOW  = 512  * 1024;      // 512 KB — resume threshold

  channel.bufferedAmountLowThreshold = BUFFER_LOW;

  const buffer = await file.arrayBuffer();
  let offset = 0;
  const totalBytes = file.size;

  // Proper event-listener based backpressure (not direct assignment)
  const waitForDrain = () => new Promise((resolve) => {
    const handler = () => {
      channel.removeEventListener('bufferedamountlow', handler);
      resolve();
    };
    channel.addEventListener('bufferedamountlow', handler);
  });

  while (offset < totalBytes) {
    // Pause if buffer is full
    while (channel.bufferedAmount > BUFFER_HIGH) {
      await waitForDrain();
    }

    const nextOffset = Math.min(offset + CHUNK_SIZE, totalBytes);
    const plainChunk = buffer.slice(offset, nextOffset);
    const encryptedChunk = await encryptChunk(cryptoKey, plainChunk);
    channel.send(encryptedChunk);
    offset = nextOffset;

    if (onProgress) {
      onProgress(offset, totalBytes);
    }
  }

  // 2. End-of-file sentinel
  channel.send(JSON.stringify({ type: 'eof' }));
  console.log(`Transfer: Completed ${file.name}`);
}

/**
 * Receives file chunks from a WebRTC DataChannel and reassembles them into a Blob.
 * Each incoming binary chunk is decrypted with AES-GCM using the shared session key.
 */
export class FileReceiver {
  constructor(cryptoKey) {
    this.cryptoKey = cryptoKey;
    this.currentFile = null;
    this.chunks = [];
    this.bytesReceived = 0;

    // Callbacks — set these before use
    this.onProgress = null;     // (fileName, bytesReceived, totalBytes)
    this.onFileComplete = null; // (blob, fileName, mimeType)
    this.onError = null;        // (error)
  }

  async handleMessage(data) {
    if (typeof data === 'string') {
      let message;
      try {
        message = JSON.parse(data);
      } catch (err) {
        console.error('FileReceiver: Could not parse string message:', err);
        return;
      }

      if (message.type === 'meta') {
        this.currentFile = {
          name: message.name,
          size: message.size,
          mimeType: message.mimeType || 'application/octet-stream'
        };
        this.chunks = [];
        this.bytesReceived = 0;

        console.log(`FileReceiver: Starting reception of "${message.name}" (${message.size} bytes)`);

        if (this.onProgress) {
          this.onProgress(this.currentFile.name, 0, this.currentFile.size);
        }

      } else if (message.type === 'eof') {
        if (!this.currentFile) {
          console.warn('FileReceiver: EOF received but no active file session.');
          return;
        }

        console.log(`FileReceiver: Reassembling "${this.currentFile.name}"...`);
        const blob = new Blob(this.chunks, { type: this.currentFile.mimeType });

        if (this.onFileComplete) {
          this.onFileComplete(blob, this.currentFile.name, this.currentFile.mimeType);
        }

        // Reset state for next file
        this.currentFile = null;
        this.chunks = [];
        this.bytesReceived = 0;
      }

    } else if (data instanceof ArrayBuffer) {
      if (!this.currentFile) {
        console.warn('FileReceiver: Binary chunk received but no active file session.');
        return;
      }

      if (!this.cryptoKey) {
        console.error('FileReceiver: No cryptoKey set — cannot decrypt incoming chunk.');
        this.onError?.(new Error('Missing decryption key.'));
        return;
      }

      try {
        const plainChunk = await decryptChunk(this.cryptoKey, data);
        this.chunks.push(plainChunk);
        this.bytesReceived += plainChunk.byteLength;

        if (this.onProgress) {
          this.onProgress(this.currentFile.name, this.bytesReceived, this.currentFile.size);
        }
      } catch (err) {
        console.error('FileReceiver: Failed to decrypt chunk:', err);
        this.onError?.(err);
      }
    }
  }
}
