# QRDrop — Secure WebRTC P2P QR File Transfer

A gorgeous, browser-native, zero-install, server-blind file transfer tool. Scan a QR code on your phone, files stream peer-to-peer, encrypted end-to-end, with the relay server never touching or seeing your file bytes.

## Key Features

- **True WebRTC P2P:** Files flow directly between devices. No storage servers or third parties.
- **AES-GCM-256 E2E Encryption:** The encryption key is generated locally on the PC, shared via QR scan, and remains completely unknown to the signaling relay. Both signaling messages (SDP/ICE) **and every file chunk** are individually encrypted with this key before being sent over the DataChannel, so file contents are end-to-end encrypted, not just protected by WebRTC's transport-level DTLS.
- **One-time Expiring QR:** Features an animated countdown ring. The QR code auto-regenerates after 90 seconds or freezes on a successful peer connection.
- **Sequential Multi-File Queue:** Supports dragging batches of files. They are transferred sequentially with dedicated progress tracking and speedometers.
- **Vibrant Glassmorphism UI:** Built with standard HTML5, CSS custom properties, and smooth micro-animations.

---

## Technical Architecture

```
PC Browser                Relay Server (Node)         Phone Browser
─────────────             ───────────────────         ─────────────
Generate room ID  
Generate AES-256 key  
Display QR (room+key+url) ←── camera scan ──────────→ Parse QR
Join room via WS ────────→ forward only   ←────────── Join room via WS
Send encrypted offer ────→ relay blind   ──────────→ Decrypt offer
                     ←──── relay blind   ←────────── Encrypt answer + ICE
                   P2P DataChannel OPEN (relay bypassed)
Send file chunks ═══════════════════════════════════→ Reassemble + download
```

---

## Setup & Running Guide

Ensure you have [Node.js](https://nodejs.org) installed.

### 1. Start the Relay Server
Open a terminal in the project directory:
```bash
cd server
npm install
npm start
```
The server will start running on port `9000`.

### 2. Start the Client Application
Open another terminal in the project directory:
```bash
cd client
npm install
npm run dev
```
The Vite development server will start. It exposes the project to your local network:
- Local URL: `http://localhost:5173/`
- Network URL: `http://<your-pc-ip>:5173/` (Use this for connecting your phone!)

---

## How to Test

1. Open `http://localhost:5173/` in your computer's browser. You will see a glowing glass card with a QR code and a countdown timer.
2. In the top right corner of the PC browser, verify that the status badge reads **"Waiting for scan"** (the relay server is connected).
3. Connect your mobile phone to the **same Wi-Fi network** as your computer.
4. On your mobile phone, open Chrome or Safari and navigate to `http://<your-pc-ip>:5173/phone.html` (Vite's console will display your network IP address).
5. Grant camera permissions. Scan the QR code displayed on your PC screen.
6. The PC and phone will automatically connect. The status badge will change to **"Connected"** (emerald).
7. Drag a file or select a file on the PC web interface.
8. Click **"Start Secure Transfer"** on the PC.
9. Watch the progress bar increment, speed calculate, and enjoy the teleport animation once the transfer finishes! The file will auto-save on your phone.
