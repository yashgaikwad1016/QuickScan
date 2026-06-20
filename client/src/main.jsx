import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter, Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom';
import QRCode from 'qrcode';
import jsQR from 'jsqr';

import { TransferProvider, useTransfer, formatBytes, getUrlParams, triggerParticles } from './TransferContext.jsx';

// ─── Shared Layout ────────────────────────────────────────────────────────────

const Sidebar = () => {
  const location = useLocation();
  const { peerConnected } = useTransfer();

  const navItems = [
    { to: '/',          icon: 'swap_horiz',          label: 'Transfers'    },
    { to: '/connect',   icon: 'devices',             label: 'Connect Node' },
    { to: '/security',  icon: 'shield',              label: 'Security'     },
    { to: '/logs',      icon: 'terminal',            label: 'Logs'         },
  ];

  return (
    <aside className="hidden md:flex flex-col h-full py-md w-64 bg-surface-container-lowest border-r border-outline-variant select-none">
      <div className="px-md mb-xl">
        <div className="font-mono-code text-mono-code text-primary tracking-tighter mb-xs">SECURE_LINK</div>
        <div className="font-mono-label text-mono-label text-on-surface-variant opacity-50">V2.1.0-STABLE</div>
      </div>

      <nav className="flex-1 space-y-1">
        {navItems.map(({ to, icon, label }) => {
          const active = location.pathname === to;
          return (
            <Link
              key={to}
              to={to}
              className={`group flex items-center px-md py-sm transition-all border-l-2 ${
                active
                  ? 'text-primary border-primary bg-surface-container'
                  : 'text-on-surface-variant border-transparent hover:bg-surface-container-high'
              }`}
            >
              <span
                className="material-symbols-outlined mr-sm"
                style={{ fontVariationSettings: active ? "'FILL' 1" : "'FILL' 0" }}
              >
                {icon}
              </span>
              <span className="font-mono-label text-mono-label">{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="px-md mt-auto pt-md border-t border-outline-variant/30">
        <div className="viewfinder-frame p-sm bg-surface-container-low">
          <div className="corner-bl" />
          <div className="corner-br" />
          <div className="flex items-center space-x-xs mb-xs">
            <div className={`w-2 h-2 rounded-full ${peerConnected ? 'bg-primary-container animate-pulse' : 'bg-error-container'}`} />
            <span className="font-mono-label text-[10px] text-primary-container uppercase tracking-widest">
              {peerConnected ? 'P2P Link Active' : 'Disconnected'}
            </span>
          </div>
          <div className="font-mono-label text-[10px] text-on-surface-variant">AES-256 · WebRTC SCTP</div>
        </div>
      </div>
    </aside>
  );
};

const TopBar = ({ title = 'Terminal_Transfer' }) => {
  const { peerConnected, isMobile } = useTransfer();
  return (
    <header className="flex justify-between items-center w-full px-margin-mobile md:px-margin-desktop h-16 bg-background border-b border-outline-variant z-40 select-none">
      <div className="flex items-center space-x-md">
        <span className="font-mono-code text-mono-code text-primary tracking-tighter">FILE_SECURE</span>
        <div className="h-4 w-px bg-outline-variant hidden md:block" />
        <h1 className="font-headline-sm text-headline-sm text-on-surface hidden md:block uppercase tracking-wider opacity-80">{title}</h1>
      </div>
      <div className="flex items-center space-x-gutter">
        <div className="flex items-center bg-surface-container px-sm py-1 border border-outline-variant space-x-sm">
          <div className={`w-2 h-2 rounded-full ${peerConnected ? 'bg-primary-container animate-pulse' : 'bg-error-container'}`} />
          <span className="font-mono-label text-mono-label text-primary">
            {peerConnected ? (isMobile ? 'connected · pc' : 'connected · phone') : 'offline'}
          </span>
          <span
            className={`material-symbols-outlined text-sm ${peerConnected ? 'text-primary-container' : 'text-on-surface-variant'}`}
            style={{ fontVariationSettings: peerConnected ? "'FILL' 1" : "'FILL' 0" }}
          >
            {peerConnected ? 'lock' : 'lock_open'}
          </span>
        </div>
        <button className="text-on-surface-variant hover:text-primary transition-colors active:scale-95">
          <span className="material-symbols-outlined">settings</span>
        </button>
      </div>
    </header>
  );
};

const MobileNav = () => {
  const location = useLocation();
  const navItems = [
    { to: '/',         icon: 'upload_file',         label: 'Send'     },
    { to: '/connect',  icon: 'download_for_offline', label: 'Connect'  },
    { to: '/security', icon: 'shield',              label: 'Vault'    },
    { to: '/logs',     icon: 'terminal',            label: 'Logs'     },
  ];
  return (
    <footer className="md:hidden fixed bottom-0 left-0 w-full flex justify-around items-center h-20 px-4 bg-surface-container-lowest border-t border-outline-variant z-50 select-none">
      {navItems.map(({ to, icon, label }) => (
        <Link
          key={to}
          to={to}
          className={`flex flex-col items-center justify-center transition-all ${location.pathname === to ? 'text-primary scale-110' : 'text-on-surface-variant'}`}
        >
          <span className="material-symbols-outlined">{icon}</span>
          <span className="font-mono-label text-[10px] mt-1 uppercase">{label}</span>
        </Link>
      ))}
    </footer>
  );
};

// Dot grid background — reused across pages
const GridBg = () => (
  <div className="absolute inset-0 pointer-events-none opacity-[0.02] overflow-hidden -z-10">
    <div className="w-full h-full" style={{ backgroundImage: 'radial-gradient(circle, #00FF94 1px, transparent 1px)', backgroundSize: '32px 32px' }} />
  </div>
);

// ─── Transfers Page ───────────────────────────────────────────────────────────

const TransfersPage = () => {
  const { fileQueue, setFileQueue, activeTransfer, receivedFiles, sendQueuedFiles, peerConnected, isMobile } = useTransfer();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const openFilePicker = () => {
    if (!peerConnected) { navigate('/connect'); return; }
    fileInputRef.current?.click();
  };

  const onFileChange = (e) => {
    const files = Array.from(e.target.files);
    if (files.length) setFileQueue(prev => [...prev, ...files]);
    e.target.value = '';
  };

  const onDragOver = (e) => { e.preventDefault(); setIsDragOver(true); };
  const onDragLeave = () => setIsDragOver(false);
  const onDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    if (!peerConnected) { navigate('/connect'); return; }
    const files = Array.from(e.dataTransfer.files);
    if (files.length) setFileQueue(prev => [...prev, ...files]);
  };

  const removeFile = (idx, e) => {
    e.stopPropagation();
    setFileQueue(prev => prev.filter((_, i) => i !== idx));
  };

  return (
    <div className="flex-1 flex flex-col relative overflow-hidden">
      <TopBar title="Transfers_Panel" />
      <div className="flex-1 flex flex-col items-center p-md lg:p-xl space-y-md overflow-y-auto pb-28 md:pb-xl">

        {/* HUD header */}
        <div className="w-full max-w-4xl flex flex-col md:flex-row md:items-end justify-between border-l border-primary/30 pl-md py-xs select-none">
          <div>
            <div className="font-mono-label text-primary uppercase tracking-[0.3em] mb-xs">
              {peerConnected ? 'Secure Session Tunnel Open' : 'Offline Mode'}
            </div>
            <div className="font-headline-lg text-headline-lg tracking-tighter uppercase">Direct Payload Injector</div>
          </div>
          <div className="font-mono-label text-on-surface-variant text-right hidden md:block text-xs opacity-60">
            SRC: {isMobile ? 'Mobile_Node' : 'Local_Host'}<br />
            DST: {peerConnected ? (isMobile ? 'Local_Host' : 'Mobile_Node') : 'Unpaired'}
          </div>
        </div>

        <div className="w-full max-w-4xl grid grid-cols-1 gap-md">

          {/* Drop Zone — hidden while transfer in progress */}
          {!activeTransfer && (
            <div
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDrop}
              onClick={openFilePicker}
              className={`custom-dashed w-full h-[220px] flex flex-col items-center justify-center transition-all cursor-pointer relative ${isDragOver ? 'bg-surface-container-high' : 'hover:bg-surface-container/30'}`}
            >
              <div className="viewfinder-frame p-sm bg-surface-container-lowest mb-sm">
                <div className="corner-bl" />
                <div className="corner-br" />
                <span className="material-symbols-outlined text-3xl text-primary-container opacity-85">
                  {peerConnected ? 'upload_file' : 'wifi_off'}
                </span>
              </div>
              <div className="text-center px-sm select-none">
                {peerConnected ? (
                  <>
                    <p className="font-mono-code text-mono-code text-primary uppercase tracking-widest mb-xs">drop files or click to inject</p>
                    <p className="font-mono-label text-mono-label text-on-surface-variant opacity-50">All file types supported · Max 2 GB per file</p>
                  </>
                ) : (
                  <>
                    <p className="font-mono-code text-mono-code text-secondary-fixed-dim uppercase tracking-widest mb-xs">Node Connection Required</p>
                    <p className="font-mono-label text-mono-label text-on-surface-variant opacity-60">Click here to generate a pairing QR code</p>
                  </>
                )}
              </div>
              <input type="file" ref={fileInputRef} onChange={onFileChange} className="hidden" multiple />
            </div>
          )}

          {/* Active transfer progress */}
          {activeTransfer && (
            <div id="transfer-card">
              <div className="viewfinder-frame bg-surface-container-low p-md relative overflow-hidden">
                <div className="corner-bl" /><div className="corner-br" />
                <div className="scan-line" />
                <div className="flex items-start justify-between mb-md">
                  <div className="flex items-center space-x-md">
                    <div className="bg-surface-variant p-sm border border-outline-variant">
                      <span className="material-symbols-outlined text-primary-container">description</span>
                    </div>
                    <div>
                      <h3 className="font-mono-code text-mono-code text-primary truncate max-w-[260px] md:max-w-md">{activeTransfer.name}</h3>
                      <p className="font-mono-label text-mono-label text-on-surface-variant uppercase text-xs">
                        {formatBytes(activeTransfer.size)} · AES-256 E2E STREAM
                      </p>
                    </div>
                  </div>
                </div>
                <div className="space-y-sm">
                  <div className="w-full h-3 bg-surface-variant border border-outline-variant overflow-hidden">
                    <div
                      className="h-full bg-primary-container relative transition-all duration-300 ease-out"
                      style={{ width: `${activeTransfer.progress}%` }}
                    >
                      <div className="absolute inset-0 bg-white/10 animate-pulse" />
                    </div>
                  </div>
                  <div className="flex justify-between font-mono-label text-mono-label text-xs">
                    <div className="flex space-x-md">
                      <span className="text-primary-container font-bold">{activeTransfer.progress}% TRANSMITTED</span>
                      {activeTransfer.speed && <span className="text-on-surface-variant">SPEED: {activeTransfer.speed}</span>}
                    </div>
                    {activeTransfer.eta && <div className="text-on-surface-variant">ETA: {activeTransfer.eta}</div>}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Queued files */}
          {fileQueue.length > 0 && !activeTransfer && (
            <div className="viewfinder-frame bg-surface-container-low p-md">
              <div className="corner-bl" /><div className="corner-br" />
              <div className="flex justify-between items-center mb-sm border-b border-outline-variant pb-xs">
                <span className="font-mono-label text-mono-label text-primary uppercase">Files in Queue ({fileQueue.length})</span>
                <button
                  onClick={sendQueuedFiles}
                  className="bg-primary-container hover:bg-primary text-on-primary-container font-mono-code text-xs font-bold px-sm py-1 flex items-center space-x-1 transition-all active:scale-95"
                >
                  <span className="material-symbols-outlined text-sm">rocket_launch</span>
                  <span>TRANSMIT ALL</span>
                </button>
              </div>
              <div className="space-y-xs max-h-40 overflow-y-auto">
                {fileQueue.map((file, idx) => (
                  <div key={idx} className="flex justify-between items-center bg-surface-container-high px-sm py-sm border border-outline-variant/30">
                    <div className="flex items-center space-x-sm overflow-hidden mr-sm">
                      <span className="material-symbols-outlined text-on-surface-variant text-sm">draft</span>
                      <span className="font-mono-label text-xs text-primary truncate max-w-xs md:max-w-md">{file.name}</span>
                      <span className="font-mono-label text-[10px] text-on-surface-variant">({formatBytes(file.size)})</span>
                    </div>
                    <button onClick={(e) => removeFile(idx, e)} className="text-on-surface-variant hover:text-error transition-colors">
                      <span className="material-symbols-outlined text-base">close</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Received files history */}
          {receivedFiles.length > 0 && (
            <div className="viewfinder-frame bg-surface-container-low p-md">
              <div className="corner-bl" /><div className="corner-br" />
              <div className="mb-sm border-b border-outline-variant pb-xs">
                <span className="font-mono-label text-mono-label text-primary-container uppercase">Received Payloads</span>
              </div>
              <div className="space-y-xs max-h-48 overflow-y-auto">
                {receivedFiles.map((file, idx) => (
                  <div key={idx} className="flex justify-between items-center bg-surface-container-high px-sm py-sm border border-outline-variant/30">
                    <div className="flex items-center space-x-sm overflow-hidden">
                      <span className="material-symbols-outlined text-primary-container text-sm">download_done</span>
                      <span className="font-mono-label text-xs text-primary truncate max-w-xs md:max-w-md">{file.name}</span>
                      <span className="font-mono-label text-[10px] text-on-surface-variant">({formatBytes(file.size)})</span>
                    </div>
                    <span className="font-mono-label text-[10px] text-primary-container uppercase bg-primary-container/10 px-sm py-[2px]">Saved</span>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
      <GridBg />
    </div>
  );
};

// ─── Camera Scanner (mobile) ──────────────────────────────────────────────────

const CameraScanner = ({ onScanned }) => {
  const videoRef = useRef(null);
  const [error, setError] = useState('');
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  useEffect(() => {
    let active = true;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    const scan = () => {
      if (!active || !videoRef.current) return;
      const v = videoRef.current;
      if (v.readyState === v.HAVE_ENOUGH_DATA) {
        canvas.width  = v.videoWidth;
        canvas.height = v.videoHeight;
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });

        if (code?.data) {
          // Try URL format first
          try {
            const url = new URL(code.data);
            const r = url.searchParams.get('r');
            const k = url.searchParams.get('k');
            const w = url.searchParams.get('w');
            if (r && k && w) { onScanned({ room: r, key: k, ws: w }); return; }
          } catch (_) { /* not a URL */ }

          // Try JSON format fallback
          try {
            const p = JSON.parse(code.data);
            if (p.r && p.k && p.w) { onScanned({ room: p.r, key: p.k, ws: p.w }); return; }
          } catch (_) { /* not JSON */ }
        }
      }
      rafRef.current = requestAnimationFrame(scan);
    };

    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 640 } }, audio: false })
      .then((stream) => {
        if (!active) { stream.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().then(() => requestAnimationFrame(scan));
        }
      })
      .catch((err) => {
        console.error('Camera error:', err);
        setError('Camera access denied. Please grant permission and reload.');
      });

    return () => {
      active = false;
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach(t => t.stop());
    };
  }, [onScanned]);

  if (error) return <div className="text-error font-mono-label text-sm uppercase text-center py-md px-md">{error}</div>;

  return (
    <div className="relative w-full max-w-[300px] md:max-w-[360px] aspect-square bg-black border border-outline-variant overflow-hidden">
      {/* Fix: correct JSX casing for boolean video attributes */}
      <video ref={videoRef} className="w-full h-full object-cover" autoPlay playsInline muted />
      <div className="absolute inset-0 border-[24px] border-background/60 pointer-events-none" />
      <div className="absolute top-[22px] left-[22px] w-6 h-6 border-t-2 border-l-2 border-primary-container pointer-events-none" />
      <div className="absolute top-[22px] right-[22px] w-6 h-6 border-t-2 border-r-2 border-primary-container pointer-events-none" />
      <div className="absolute bottom-[22px] left-[22px] w-6 h-6 border-b-2 border-l-2 border-primary-container pointer-events-none" />
      <div className="absolute bottom-[22px] right-[22px] w-6 h-6 border-b-2 border-r-2 border-primary-container pointer-events-none" />
      <div className="scan-line" />
    </div>
  );
};

// ─── Connect Page ─────────────────────────────────────────────────────────────

const ConnectPage = () => {
  const { connectionState, roomId, timeLeft, isMobile, startPCInitiator, connectMobileReceiver, onSessionTimeoutRef, disconnectAll } = useTransfer();
  const navigate   = useNavigate();
  const canvasRef  = useRef(null);

  // Mobile: check if URL contains scanned credentials from a native camera scan
  useEffect(() => {
    if (!isMobile) return;
    const { r, k, w } = getUrlParams();
    if (r && k && w) {
      console.log('Mobile: URL params found, connecting...');
      connectMobileReceiver(r, k, w, navigate);
    }
  }, [isMobile]); // eslint-disable-line

  // Desktop: generate session & render QR
  useEffect(() => {
    if (isMobile) return;

    const generateSession = () => {
      startPCInitiator((roomCode, keyB64, wsUrl) => {
        const url = `${window.location.protocol}//${window.location.host}/?r=${roomCode}&k=${encodeURIComponent(keyB64)}&w=${encodeURIComponent(wsUrl)}#/connect`;
        if (canvasRef.current) {
          QRCode.toCanvas(canvasRef.current, url, {
            width: 256, margin: 1,
            color: { dark: '#0A0E0F', light: '#FFFFFF' },
            errorCorrectionLevel: 'M'
          }).catch(console.error);
        }
      });
    };

    generateSession();
    onSessionTimeoutRef.current = generateSession;

    return () => {
      onSessionTimeoutRef.current = null;
      disconnectAll();
    };
  }, [isMobile]); // eslint-disable-line

  const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2,'0')}:${String(s % 60).padStart(2,'0')}`;

  return (
    <div className="flex-1 flex flex-col relative radial-glow">
      <TopBar title="Secure_Connect" />
      <div className="absolute inset-0 opacity-[0.03] pointer-events-none -z-10" style={{ backgroundImage: 'radial-gradient(#00FF94 1px, transparent 0)', backgroundSize: '32px 32px' }} />

      <main className="flex-1 flex flex-col items-center justify-center p-md pb-28 md:pb-xl">
        <div className="flex flex-col items-center gap-md z-10 w-full max-w-md">

          {/* Status pill */}
          <div className="flex items-center gap-sm bg-surface-container-low border border-outline-variant px-md py-xs select-none">
            <div className={`w-2 h-2 rounded-full ${connectionState === 'connecting' ? 'bg-secondary-fixed-dim animate-pulse' : 'bg-secondary-container pulse-amber'}`} />
            <span className="font-mono-label text-mono-label text-secondary uppercase tracking-widest text-[11px]">
              {connectionState === 'connecting'
                ? 'negotiating p2p tunnel'
                : isMobile ? 'camera alignment required' : 'awaiting peer scan'}
            </span>
          </div>

          {/* QR canvas / Camera viewfinder */}
          <div className="viewfinder-bracket p-sm md:p-md w-full flex justify-center">
            <div className="bracket-child relative p-sm bg-surface-container-lowest border border-outline-variant flex justify-center">
              {isMobile ? (
                <CameraScanner onScanned={({ room, key, ws }) => connectMobileReceiver(room, key, ws, navigate)} />
              ) : (
                <div className="relative bg-white p-base shadow-[0_0_40px_rgba(0,255,148,0.15)] border border-primary-container flex items-center justify-center">
                  <div className="scanline-qr" />
                  <canvas ref={canvasRef} className="w-48 h-48 md:w-64 md:h-64" />
                </div>
              )}
              <div className="absolute -top-6 -left-4 font-mono-label text-[10px] text-outline opacity-50 uppercase select-none">SEC_CH_01</div>
              <div className="absolute -top-6 -right-4 font-mono-label text-[10px] text-outline opacity-50 uppercase select-none">V2.1.0</div>
            </div>
          </div>

          {/* Room code & timer */}
          <div className="text-center flex flex-col gap-xs select-none">
            {roomId && (
              <div className="font-mono-code text-[22px] md:text-[32px] text-primary-container tracking-[0.2em] font-bold">
                ROOM · {roomId}
              </div>
            )}
            {!isMobile && (
              <div className="font-mono-label text-mono-label text-on-surface-variant/60 uppercase tracking-widest mt-base text-xs">
                Expires in <span className="text-primary-container">{fmtTime(timeLeft)}</span>
              </div>
            )}
            {isMobile && (
              <div className="font-mono-label text-[11px] text-on-surface-variant/60 uppercase tracking-widest mt-base">
                Point camera at the QR code on the PC screen
              </div>
            )}
          </div>

        </div>
      </main>

      <footer className="fixed bottom-20 md:bottom-0 left-0 w-full flex flex-col md:flex-row justify-between items-center px-margin-mobile md:px-margin-desktop h-16 border-t border-outline-variant bg-background/50 backdrop-blur-sm z-40 select-none">
        <p className="font-mono-label text-mono-label text-on-surface-variant uppercase text-[11px] text-center md:text-left py-xs md:py-0">
          {isMobile ? 'camera stream is processed entirely in your browser' : "scan with your phone's camera — no app required"}
        </p>
        <div className="hidden md:flex gap-md text-xs">
          {['AES-256 E2E Encrypted', 'WebRTC Direct P2P'].map(t => (
            <div key={t} className="flex items-center gap-xs">
              <span className="w-1.5 h-1.5 bg-primary-container" />
              <span className="font-mono-label text-mono-label text-on-surface-variant uppercase">{t}</span>
            </div>
          ))}
        </div>
      </footer>
    </div>
  );
};

// ─── Security Page ────────────────────────────────────────────────────────────

const SecurityPage = () => {
  const { peerConnected } = useTransfer();

  const cards = [
    {
      icon: 'vpn_key', title: 'AES-GCM-256 CRYPTO',
      body: 'Every session uses a locally-generated, single-use 256-bit symmetric key embedded in the QR code. Signalling messages are encrypted end-to-end — the relay server forwards opaque ciphertext only.',
      stat: ['CIPHER MODE', 'ACTIVE_ENCRYPTED']
    },
    {
      icon: 'route', title: 'WEBRTC P2P LINK',
      body: 'Once the signalling handshake completes, an SCTP DataChannel opens directly between browsers. File bytes bypass your server entirely — the relay is never involved after pairing.',
      stat: ['P2P TUNNEL', peerConnected ? 'ESTABLISHED' : 'STANDBY']
    },
    {
      icon: 'hub', title: 'ZERO STORAGE TRACE',
      body: 'No database, no account, no persistence. Room IDs and keys exist only for the session lifetime. Nothing is written to disk on the relay. Closing the tab destroys all session material.',
      stat: ['PERSISTENT CACHE', 'DISABLED']
    },
    {
      icon: 'dns', title: 'STUN ICE TRAVERSAL',
      body: 'Uses public STUN servers to discover public IP/port pairs and traverse NAT. All actual file data travels directly over the UDP/SCTP DataChannel, never through STUN infrastructure.',
      stat: ['STUN', 'STUN.L.GOOGLE.COM']
    },
  ];

  return (
    <div className="flex-1 flex flex-col relative overflow-hidden">
      <TopBar title="Security_Vault" />
      <div className="flex-1 flex flex-col items-center p-md lg:p-xl space-y-md overflow-y-auto pb-28 md:pb-xl">
        <div className="w-full max-w-4xl border-l border-primary/30 pl-md py-xs select-none">
          <div className="font-mono-label text-primary uppercase tracking-[0.3em] mb-xs">Protocol Analysis</div>
          <div className="font-headline-lg text-headline-lg tracking-tighter uppercase">Security Architecture</div>
        </div>
        <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-md">
          {cards.map(({ icon, title, body, stat }) => (
            <div key={title} className="viewfinder-frame bg-surface-container-low p-md">
              <div className="corner-bl" /><div className="corner-br" />
              <div className="flex items-center space-x-sm mb-sm text-primary-container">
                <span className="material-symbols-outlined text-2xl">{icon}</span>
                <h3 className="font-mono-code text-mono-code font-bold">{title}</h3>
              </div>
              <p className="font-mono-label text-xs text-on-surface-variant leading-relaxed">{body}</p>
              <div className="mt-md pt-sm border-t border-outline-variant/30 flex justify-between text-[11px] font-mono-label">
                <span className="text-on-surface-variant">{stat[0]}</span>
                <span className="text-primary-container">{stat[1]}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <GridBg />
    </div>
  );
};

// ─── Logs Page ────────────────────────────────────────────────────────────────

const LogsPage = () => {
  const { logs, clearLogs } = useTransfer();
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  return (
    <div className="flex-1 flex flex-col relative overflow-hidden">
      <TopBar title="Terminal_Logs" />
      <div className="flex-1 flex flex-col items-center p-md lg:p-xl space-y-md overflow-y-auto pb-28 md:pb-xl">

        <div className="w-full max-w-4xl flex justify-between items-end border-l border-primary/30 pl-md py-xs select-none">
          <div>
            <div className="font-mono-label text-primary uppercase tracking-[0.3em] mb-xs">Diagnostic Console</div>
            <div className="font-headline-lg text-headline-lg tracking-tighter uppercase">Audit Stream</div>
          </div>
          <button
            onClick={clearLogs}
            className="border border-outline hover:border-primary text-on-surface-variant hover:text-primary px-sm py-1 font-mono-label text-xs uppercase transition-all active:scale-95 flex items-center space-x-1 mb-xs"
          >
            <span className="material-symbols-outlined text-sm">delete_sweep</span>
            <span>Flush</span>
          </button>
        </div>

        <div className="w-full max-w-4xl viewfinder-frame bg-black p-md flex flex-col h-[420px] shadow-2xl">
          <div className="corner-bl" /><div className="corner-br" />
          <div className="flex items-center space-x-sm border-b border-outline-variant/30 pb-xs mb-sm text-[11px] font-mono-label select-none opacity-60">
            <span className="w-2 h-2 rounded-full bg-primary-container animate-pulse" />
            <span>SCTP AUDIT LOG · {logs.length} ENTRIES</span>
          </div>
          <div className="flex-1 overflow-y-auto space-y-[2px] pr-sm font-mono-code text-xs">
            {logs.length === 0 ? (
              <div className="text-on-surface-variant/40 italic select-none pt-md">
                [no events yet — initiate a connection or transfer to populate this stream]
              </div>
            ) : (
              logs.map((line, idx) => (
                <div key={idx} className="leading-relaxed hover:bg-surface-container-high/40 px-xs py-[1px] transition-colors">
                  <span className="text-primary-container font-medium mr-sm">›</span>
                  <span className="text-on-surface-variant">{line}</span>
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>
        </div>

      </div>
      <GridBg />
    </div>
  );
};

// ─── Root App ─────────────────────────────────────────────────────────────────

const App = () => (
  <TransferProvider>
    <HashRouter>
      <div className="flex h-screen w-full overflow-hidden bg-background">
        <Sidebar />
        <div className="flex-1 flex flex-col relative h-full bg-background overflow-hidden">
          <Routes>
            <Route path="/"         element={<TransfersPage />} />
            <Route path="/connect"  element={<ConnectPage   />} />
            <Route path="/security" element={<SecurityPage  />} />
            <Route path="/logs"     element={<LogsPage      />} />
          </Routes>
        </div>
        <MobileNav />
      </div>
    </HashRouter>
  </TransferProvider>
);

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
