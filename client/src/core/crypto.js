/**
 * Helper to convert an ArrayBuffer to a Base64 string
 */
function bufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

/**
 * Helper to convert a Base64 string to a Uint8Array
 */
function base64ToBuffer(base64) {
  const binaryString = window.atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

/**
 * Generates an ephemeral AES-GCM 256-bit key
 */
export async function generateKey() {
  return await crypto.subtle.generateKey(
    {
      name: 'AES-GCM',
      length: 256,
    },
    true, // extractable
    ['encrypt', 'decrypt']
  );
}

/**
 * Exports a CryptoKey to a Base64 string
 */
export async function exportKey(key) {
  const rawKey = await crypto.subtle.exportKey('raw', key);
  return bufferToBase64(rawKey);
}

/**
 * Imports a Base64 string to a CryptoKey for AES-GCM
 */
export async function importKey(base64Str) {
  const keyBuffer = base64ToBuffer(base64Str);
  return await crypto.subtle.importKey(
    'raw',
    keyBuffer,
    {
      name: 'AES-GCM',
      length: 256,
    },
    true,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts a JS object with AES-GCM and returns a plain object ready for JSON transfer
 */
export async function encryptMessage(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encodedText = new TextEncoder().encode(JSON.stringify(obj));
  
  const ciphertextBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv,
    },
    key,
    encodedText
  );

  return {
    iv: Array.from(iv),
    ciphertext: Array.from(new Uint8Array(ciphertextBuffer))
  };
}

/**
 * Decrypts an encrypted message back to its original JS object
 */
export async function decryptMessage(key, encryptedData) {
  const iv = new Uint8Array(encryptedData.iv);
  const ciphertext = new Uint8Array(encryptedData.ciphertext);

  const decryptedBuffer = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv,
    },
    key,
    ciphertext
  );

  const decodedText = new TextDecoder().decode(decryptedBuffer);
  return JSON.parse(decodedText);
}

const IV_LENGTH = 12; // bytes, standard for AES-GCM

/**
 * Encrypts a raw binary chunk (ArrayBuffer) with AES-GCM for transfer over
 * the DataChannel. Returns a single ArrayBuffer: [12-byte IV][ciphertext+tag],
 * so it can be sent directly as a binary message with no JSON/base64 overhead.
 */
export async function encryptChunk(key, arrayBuffer) {
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));

  const ciphertextBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    arrayBuffer
  );

  const combined = new Uint8Array(IV_LENGTH + ciphertextBuffer.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(ciphertextBuffer), IV_LENGTH);
  return combined.buffer;
}

/**
 * Decrypts a binary chunk produced by encryptChunk(). Expects an ArrayBuffer
 * laid out as [12-byte IV][ciphertext+tag] and returns the plaintext ArrayBuffer.
 */
export async function decryptChunk(key, combinedBuffer) {
  const combined = new Uint8Array(combinedBuffer);
  const iv = combined.slice(0, IV_LENGTH);
  const ciphertext = combined.slice(IV_LENGTH);

  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext
  );

  return decryptedBuffer;
}
