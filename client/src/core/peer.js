export class PeerManager {
  constructor(signalingClient, isInitiator) {
    this.signaling = signalingClient;
    this.isInitiator = isInitiator;
    this.pc = null;
    this.dataChannel = null;
    this.listeners = {};
    this.pendingCandidates = []; // Queue candidates until remote desc is set
    this.remoteDescSet = false;

    this.init();
  }

  init() {
    console.log(`Initializing PeerConnection. Initiator: ${this.isInitiator}`);

    this.pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    });

    // Handle local ICE candidates — send them to peer via signaling
    this.pc.onicecandidate = (event) => {
      if (event.candidate) {
        console.log('Peer: Found local ICE candidate, sending via signaling...');
        this.signaling.sendSignal({
          type: 'ice',
          candidate: event.candidate
        }).catch(err => console.warn('Peer: Failed to send ICE candidate:', err));
      } else {
        console.log('Peer: All local ICE candidates gathered.');
      }
    };

    // Track connection state changes
    this.pc.onconnectionstatechange = () => {
      console.log('Peer: Connection state changed to:', this.pc.connectionState);
      this.trigger('stateChange', this.pc.connectionState);
    };

    this.pc.oniceconnectionstatechange = () => {
      console.log('Peer: ICE Connection state changed to:', this.pc.iceConnectionState);
      this.trigger('iceStateChange', this.pc.iceConnectionState);
    };

    if (this.isInitiator) {
      // Create DataChannel on the initiator/PC side
      console.log('Peer: Creating RTC Data Channel "file-transfer"');
      this.dataChannel = this.pc.createDataChannel('file-transfer', {
        ordered: true // Guaranteed delivery order for file chunks
      });
      this.setupDataChannelListeners(this.dataChannel);
    } else {
      // Handle incoming DataChannel on the responder/phone side
      this.pc.ondatachannel = (event) => {
        console.log('Peer: Data Channel received from initiator.');
        this.dataChannel = event.channel;
        this.setupDataChannelListeners(this.dataChannel);
      };
    }

    // Set up signaling client listeners to handle SDP and ICE
    this.signaling.on('signal', async (signal) => {
      try {
        if (signal.type === 'offer' && !this.isInitiator) {
          console.log('Peer: Received offer, setting remote description...');
          await this.pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          this.remoteDescSet = true;

          // Flush any ICE candidates that arrived before remote description
          await this.flushPendingCandidates();

          console.log('Peer: Creating and setting local answer description...');
          const answer = await this.pc.createAnswer();
          await this.pc.setLocalDescription(answer);

          this.signaling.sendSignal({
            type: 'answer',
            sdp: answer
          });

        } else if (signal.type === 'answer' && this.isInitiator) {
          console.log('Peer: Received answer, setting remote description...');
          await this.pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          this.remoteDescSet = true;

          // Flush any ICE candidates that arrived before remote description
          await this.flushPendingCandidates();

        } else if (signal.type === 'ice') {
          if (this.remoteDescSet) {
            console.log('Peer: Adding remote ICE candidate...');
            await this.pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } else {
            // Queue candidate until remote description is set
            console.log('Peer: Queuing ICE candidate (remote desc not set yet).');
            this.pendingCandidates.push(signal.candidate);
          }
        }
      } catch (err) {
        console.error('Peer: Error processing signaling message:', err);
      }
    });

    // Initiator creates and sends offer once the peer joins the room
    this.signaling.on('peer-joined', async () => {
      if (this.isInitiator) {
        console.log('Peer: Peer has joined room. Generating offer...');
        try {
          const offer = await this.pc.createOffer();
          await this.pc.setLocalDescription(offer);
          this.signaling.sendSignal({
            type: 'offer',
            sdp: offer
          });
        } catch (err) {
          console.error('Peer: Failed to create/send offer:', err);
        }
      }
    });
  }

  async flushPendingCandidates() {
    while (this.pendingCandidates.length > 0) {
      const candidate = this.pendingCandidates.shift();
      try {
        console.log('Peer: Flushing queued ICE candidate...');
        await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('Peer: Failed to add queued ICE candidate:', err);
      }
    }
  }

  setupDataChannelListeners(channel) {
    channel.binaryType = 'arraybuffer';

    channel.onopen = () => {
      console.log('Peer: Data Channel is OPEN.');
      this.trigger('channelOpen', channel);
    };

    channel.onclose = () => {
      console.log('Peer: Data Channel is CLOSED.');
      this.trigger('channelClose');
    };

    channel.onerror = (error) => {
      console.error('Peer: Data Channel error:', error);
      this.trigger('channelError', error);
    };

    channel.onmessage = (event) => {
      this.trigger('message', event.data);
    };
  }

  on(event, callback) {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(callback);
  }

  trigger(event, data) {
    if (this.listeners[event]) {
      this.listeners[event].forEach(cb => {
        try {
          cb(data);
        } catch (e) {
          console.error(`Error in peer manager listener for ${event}:`, e);
        }
      });
    }
  }

  close() {
    this.remoteDescSet = false;
    this.pendingCandidates = [];
    if (this.dataChannel) {
      this.dataChannel.close();
      this.dataChannel = null;
    }
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
  }
}
