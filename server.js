/**
 * Minimal static server + authoritative 6-digit room-code registry for PeerJS.
 * Run with: npm init -y && npm install express && node server.js
 */
const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const ROOM_TTL_MS = 10 * 60 * 1000; // Expire inactive rooms after 10 min
const MAX_PLAYERS = 4;

app.use(express.json());
app.use(express.static(path.join(__dirname)));

// In-memory room directory (swap with Redis/Firebase for multi-instance hosting)
const rooms = new Map();

function pruneExpiredRooms() {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (now - room.updatedAt > ROOM_TTL_MS) rooms.delete(code);
  }
}
setInterval(pruneExpiredRooms, 60 * 1000);

app.post('/api/rooms', (req, res) => {
  pruneExpiredRooms();
  const { code, hostPeerId } = req.body || {};
  if (!/^\d{6}$/.test(String(code)) || !hostPeerId) {
    return res.status(400).json({ error: 'invalid_payload' });
  }
  if (rooms.has(code)) {
    return res.status(409).json({ error: 'duplicate_code' });
  }
  const room = {
    code,
    hostPeerId,
    status: 'lobby',
    playerCount: 1,
    maxPlayers: MAX_PLAYERS,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  rooms.set(code, room);
  res.status(201).json(room);
});

app.get('/api/rooms/:code', (req, res) => {
  pruneExpiredRooms();
  const room = rooms.get(req.params.code);
  if (!room) return res.status(404).json({ error: 'not_found' });
  res.json(room);
});

app.patch('/api/rooms/:code', (req, res) => {
  const room = rooms.get(req.params.code);
  if (!room) return res.status(404).json({ error: 'not_found' });
  if (typeof req.body?.status === 'string') room.status = req.body.status;
  if (typeof req.body?.playerCount === 'number') {
    room.playerCount = Math.max(0, Math.min(MAX_PLAYERS, req.body.playerCount));
  }
  room.updatedAt = Date.now();
  res.json(room);
});

app.delete('/api/rooms/:code', (req, res) => {
  rooms.delete(req.params.code);
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Apex Timberline running at http://localhost:${PORT}`);
});
