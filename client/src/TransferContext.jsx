import { createContext, useContext, useState, useRef } from 'react';
import { FileReceiver } from './core/transfer.js';
import { generateKey, exportKey, importKey } from './core/crypto.js';
import { SignalingClient } from './core/signaling.js';
import { PeerManager } from './core/peer.js';
import { sendFile } from './core/transfer.js';

// Format helpers (shared)
export function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

// Robust URL query param reader — works across hash-based routing
export function getUrlParams() {
  const sp = new URLSearchParams(window.location.search);
  let r = sp.get('r'), k = sp.get('k'), w = sp.get('w');

  if (!r || !k || !w) {
    const hash = window.location.hash;
    const qi = hash.indexOf('?');
    if (qi !== -1) {
      const hp = new URLSearchParams(hash.substring(qi + 1));
      r = r || hp.get('r');
      k = k || hp.get('k');
      w = w || hp.get('w');
    }
  }
  return { r, k, w };
}

// Particle burst animation on element
export function triggerParticles(elementId) {
  const el = document.getElementById(elementId);
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

  for (let i = 0; i < 40; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    const size = Math.random() * 8 + 4;
    p.style.width = `${size}px`;
    p.style.height = `${size}px`;
    p.style.backgroundColor = Math.random() > 0.4 ? '#00FF94' : '#feb700';
    p.style.left = `${cx}px`;
    p.style.top  = `${cy}px`;
    const angle = Math.random() * Math.PI * 2;
    const dist  = Math.random() * 160 + 60;
    p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 800);
  }

  el.classList.add('pulse-complete');
  setTimeout(() => el.classList.remove('pulse-complete'), 600);
}

// Context definition
export const TransferContext = createContext(null);
export const useTransfer = () => useContext(TransferContext);

// Provider component
export function TransferProvider({ children }) {
  const [connectionState, setConnectionState] = useState('disconnected');
  const [roomId, setRoomId]       = useState('');
  const [timeLeft, setTimeLeft]   = useState(90);
  const [fileQueue, setFileQueue] = useState([]);
  const [activeTransfer, setActiveTransfer] = useState(null);
  const [receivedFiles, setReceivedFiles]   = useState([]);
  const [peerConnected, setPeerConnected]   = useState(false);
  const [logs, setLogs] = useState([]);

  const signalingRef      = useRef(null);
  const peerRef           = useRef(null);
  const dataChannelRef    = useRef(null);
  const fileReceiverRef   = useRef(null);
  const sessionTimerRef   = useRef(null);
  const onSessionTimeoutRef = useRef(null);
  const cryptoKeyRef      = useRef(null);

  // Detect mobile once (stable during session)
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

  const addLog = (msg) => {
    const t = new Date().toTimeString().split(' ')[0];
    setLogs(prev => [...prev, `[${t}] ${msg}`].slice(-60));
  };
  const clearLogs = () => setLogs([]);

  const disconnectAll = () => {
    addLog('SYSTEM: Terminating all active links.');
    clearInterval(sessionTimerRef.current);
    sessionTimerRef.current = null;
    signalingRef.current?.close();
    signalingRef.current = null;
    peerRef.current?.close();
    peerRef.current = null;
    dataChannelRef.current = null;
    cryptoKeyRef.current = null;
    setPeerConnected(false);
    setConnectionState('disconnected');
  };

  // --- Setup shared receiver callbacks (bidirectional: both PC and phone can receive) ---
  const setupReceiver = (peer) => {
    const receiver = new FileReceiver(cryptoKeyRef.current);
    fileReceiverRef.current = receiver;

    receiver.onProgress = (name, received, total) => {
      setActiveTransfer({
        name, size: total,
        progress: Math.floor((received / total) * 100),
        speed: '', eta: ''
      });
      setConnectionState('transferring');
    };

    receiver.onError = (err) => {
      addLog(`ERROR: Decryption failed — ${err.message}`);
    };

    receiver.onFileComplete = (blob, name, mimeType) => {
      triggerParticles('transfer-card');
      addLog(`RECEIVER: Saved "${name}" (${formatBytes(blob.size)})`);

      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setReceivedFiles(prev => [...prev, { name, size: blob.size, type: mimeType, status: 'Saved' }]);
      setActiveTransfer(null);
      setConnectionState('connected');
    };

    peer.on('message', (data) => receiver.handleMessage(data));
  };

  // --- PC Initiator: Generate session + wait for scan ---
  const startPCInitiator = async (onSessionCreated) => {
    disconnectAll();
    setConnectionState('waiting');
    setTimeLeft(90);
    addLog('INITIATOR: Generating ephemeral session key...');

    try {
      const roomBytes = new Uint8Array(4);
      crypto.getRandomValues(roomBytes);
      const newRoomId = Array.from(roomBytes).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
      setRoomId(newRoomId);
      addLog(`INITIATOR: Room created: ${newRoomId}`);

      const cryptoKey = await generateKey();
      cryptoKeyRef.current = cryptoKey;
      const rawKeyB64 = await exportKey(cryptoKey);
      addLog('INITIATOR: AES-GCM-256 key generated.');

      const wsUrl = `ws://${window.location.hostname}:9000`;

      onSessionCreated?.(newRoomId, rawKeyB64, wsUrl);

      const signaling = new SignalingClient(wsUrl, newRoomId, cryptoKey);
      signalingRef.current = signaling;

      const peer = new PeerManager(signaling, true);
      peerRef.current = peer;

      setupReceiver(peer);

      peer.on('channelOpen', (channel) => {
        dataChannelRef.current = channel;
        setPeerConnected(true);
        setConnectionState('connected');
        addLog('TUNNEL: P2P DataChannel open.');
        clearInterval(sessionTimerRef.current);
        sessionTimerRef.current = null;
      });

      peer.on('channelClose', () => {
        addLog('TUNNEL: DataChannel closed. Regenerating...');
        disconnectAll();
        onSessionTimeoutRef.current?.();
      });

      peer.on('stateChange', (state) => {
        addLog(`PEER: ${state.toUpperCase()}`);
        if (state === 'connecting') setConnectionState('connecting');
        if (state === 'failed') {
          disconnectAll();
          onSessionTimeoutRef.current?.();
        }
      });

      await signaling.connect();
      addLog('SIGNALING: Connected. Waiting for peer to scan QR...');

      let seconds = 90;
      sessionTimerRef.current = setInterval(() => {
        seconds--;
        setTimeLeft(seconds);
        if (seconds <= 0) {
          clearInterval(sessionTimerRef.current);
          sessionTimerRef.current = null;
          addLog('SYSTEM: Session expired. Regenerating QR...');
          onSessionTimeoutRef.current?.();
        }
      }, 1000);

    } catch (e) {
      console.error('PC init error:', e);
      addLog(`ERROR: PC init failed — ${e.message}`);
      setConnectionState('disconnected');
    }
  };

  // --- Mobile Responder: Connect using scanned QR credentials ---
  const connectMobileReceiver = async (roomCode, base64Key, wsUrl, navigate) => {
    disconnectAll();
    setConnectionState('connecting');
    const id = roomCode.toUpperCase();
    setRoomId(id);
    addLog(`RESPONDER: Connecting to room ${id}...`);

    try {
      const importedKey = await importKey(base64Key);
      cryptoKeyRef.current = importedKey;
      addLog('RESPONDER: Key imported.');

      const signaling = new SignalingClient(wsUrl, id, importedKey);
      signalingRef.current = signaling;

      const peer = new PeerManager(signaling, false);
      peerRef.current = peer;

      setupReceiver(peer);

      peer.on('channelOpen', (channel) => {
        dataChannelRef.current = channel;
        setPeerConnected(true);
        setConnectionState('connected');
        addLog('TUNNEL: P2P DataChannel open.');
        navigate('/');
      });

      peer.on('channelClose', () => {
        addLog('TUNNEL: DataChannel closed.');
        disconnectAll();
        navigate('/connect');
      });

      peer.on('stateChange', (state) => {
        addLog(`PEER: ${state.toUpperCase()}`);
        if (state === 'failed') {
          addLog('ERROR: Responder handshake failed.');
          disconnectAll();
          navigate('/connect');
        }
      });

      await signaling.connect();
      addLog('RESPONDER: Signaling connected. Awaiting offer...');

    } catch (e) {
      console.error('Mobile connection error:', e);
      addLog(`ERROR: Responder failed — ${e.message}`);
      alert('Connection failed. Please scan the QR code again.');
      disconnectAll();
      navigate('/connect');
    }
  };

  // --- Sequential file sender ---
  const sendQueuedFiles = async () => {
    const channel = dataChannelRef.current;
    if (!channel || channel.readyState !== 'open') {
      alert('No open connection. Please reconnect devices first.');
      return;
    }

    setConnectionState('transferring');
    const queue = [...fileQueue];
    setFileQueue([]);
    addLog(`SENDER: Starting batch of ${queue.length} file(s).`);

    for (const file of queue) {
      let speedBytes = 0;
      let lastTime = Date.now();

      setActiveTransfer({ name: file.name, size: file.size, progress: 0, speed: '', eta: '--:--' });
      addLog(`SENDER: Transmitting "${file.name}" (${formatBytes(file.size)})`);

      try {
        await sendFile(channel, file, (sent, total) => {
          const now = Date.now();
          const elapsed = now - lastTime;

          let speed = '', eta = '';
          if (elapsed >= 300 || sent === total) {
            const bps = ((sent - speedBytes) / elapsed) * 1000;
            speed = `${formatBytes(bps)}/s`;
            if (bps > 0) {
              const secs = Math.ceil((total - sent) / bps);
              eta = `${String(Math.floor(secs / 60)).padStart(2,'0')}:${String(secs % 60).padStart(2,'0')}`;
            }
            lastTime = now;
            speedBytes = sent;
          }

          setActiveTransfer({
            name: file.name,
            size: total,
            progress: Math.floor((sent / total) * 100),
            speed,
            eta
          });
        }, cryptoKeyRef.current);

        triggerParticles('transfer-card');
        addLog(`SENDER: "${file.name}" transmitted successfully.`);
        await new Promise(r => setTimeout(r, 900));

      } catch (err) {
        console.error('Send error:', err);
        addLog(`ERROR: Transmission of "${file.name}" aborted.`);
        alert(`Transfer failed: ${file.name}`);
        break;
      }
    }

    setActiveTransfer(null);
    setConnectionState('connected');
  };

  return (
    <TransferContext.Provider value={{
      connectionState, roomId, timeLeft,
      fileQueue, setFileQueue,
      activeTransfer, receivedFiles,
      peerConnected, isMobile,
      logs, clearLogs, addLog,
      startPCInitiator, connectMobileReceiver,
      sendQueuedFiles, onSessionTimeoutRef, disconnectAll
    }}>
      {children}
    </TransferContext.Provider>
  );
}
