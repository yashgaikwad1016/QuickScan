const CHUNK_SIZE = 16384; // 16 KB chunks — safe and fast for RTCDataChannel

/**
 * Sends a file over a WebRTC DataChannel with robust backpressure handling.
 * @param {RTCDataChannel} channel
 * @param {File} file
 * @param {Function} onProgress - (bytesSent, totalBytes)
 */
export async function sendFile(channel, file, onProgress) {
  console.log(`Transfer: Starting ${file.name} (${file.size} bytes)`);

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
    channel.send(buffer.slice(offset, nextOffset));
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
 */
export class FileReceiver {
  constructor() {
    this.currentFile = null;
    this.chunks = [];
    this.bytesReceived = 0;

    // Callbacks — set these before use
    this.onProgress = null;     // (fileName, bytesReceived, totalBytes)
    this.onFileComplete = null; // (blob, fileName, mimeType)
  }

  handleMessage(data) {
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

      this.chunks.push(data);
      this.bytesReceived += data.byteLength;

      if (this.onProgress) {
        this.onProgress(this.currentFile.name, this.bytesReceived, this.currentFile.size);
      }
    }
  }
}
