const { WebSocketServer } = require('ws');

const port = process.env.PORT || 9000;
const wss = new WebSocketServer({ port });

// Map of roomId -> Set of WebSocket clients
const rooms = new Map();

wss.on('connection', (ws) => {
  let currentRoom = null;

  console.log('New WebSocket connection established.');

  ws.on('message', (messageText) => {
    try {
      const data = JSON.parse(messageText);

      if (data.type === 'join') {
        const roomId = data.room;
        if (!roomId) {
          ws.send(JSON.stringify({ error: 'Missing room ID' }));
          return;
        }

        currentRoom = roomId;
        if (!rooms.has(roomId)) {
          rooms.set(roomId, new Set());
        }
        rooms.get(roomId).add(ws);
        
        console.log(`Client joined room: ${roomId} (Total peers: ${rooms.get(roomId).size})`);
        
        // Notify other client in the room that a peer has joined
        // (This helps initiate the connection)
        broadcastToRoom(roomId, ws, JSON.stringify({ type: 'peer-joined' }));
        return;
      }

      // Forward any other message to other clients in the same room
      if (currentRoom) {
        broadcastToRoom(currentRoom, ws, messageText.toString());
      } else {
        console.warn('Received signaling message before client joined any room.');
      }
    } catch (err) {
      console.error('Error handling message:', err);
    }
  });

  ws.on('close', () => {
    console.log('WebSocket connection closed.');
    if (currentRoom && rooms.has(currentRoom)) {
      const roomClients = rooms.get(currentRoom);
      roomClients.delete(ws);
      console.log(`Client left room: ${currentRoom} (Remaining peers: ${roomClients.size})`);
      
      // Notify other peers of disconnection
      broadcastToRoom(currentRoom, null, JSON.stringify({ type: 'peer-left' }));

      if (roomClients.size === 0) {
        rooms.delete(currentRoom);
        console.log(`Room ${currentRoom} cleaned up.`);
      }
    }
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });
});

function broadcastToRoom(roomId, senderWs, rawPayload) {
  const roomClients = rooms.get(roomId);
  if (!roomClients) return;

  for (const client of roomClients) {
    if (client !== senderWs && client.readyState === 1) { // 1 = OPEN
      client.send(rawPayload);
    }
  }
}

console.log(`Relay server running on port ${port}`);
