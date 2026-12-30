/**
 * Minimal static server + authoritative 6-digit room-code registry for PeerJS.
 * Run with: npm init -y && npm install express && node server.js
 */
const crypto = require('crypto');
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

function generateUniqueCode() {
  for (let i = 0; i < 25; i++) {
    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    if (!rooms.has(code)) return code;
  }
  return null;
}

app.post('/api/rooms/generate', (req, res) => {
  pruneExpiredRooms();
  const code = generateUniqueCode();
  if (!code) return res.status(503).json({ error: 'no_codes_available' });
  res.json({ code });
});

app.post('/api/rooms', (req, res) => {
  pruneExpiredRooms();
  const { hostPeerId } = req.body || {};
  let { code } = req.body || {};
  if (!hostPeerId) {
    return res.status(400).json({ error: 'invalid_payload' });
  }
  if (!code) {
    code = generateUniqueCode();
    if (!code) return res.status(503).json({ error: 'no_codes_available' });
  }
  code = String(code).trim();
  if (!/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'invalid_payload' });
  }
  if (rooms.has(code)) {
    return res.status(409).json({ error: 'duplicate_code' });
  }
  const room = {
    code,
    hostPeerId: String(hostPeerId),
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
  const room = rooms.get(String(req.params.code).trim());
  if (!room) return res.status(404).json({ error: 'not_found' });
  res.json(room);
});

app.post('/api/rooms/:code/join', (req, res) => {
  pruneExpiredRooms();
  const room = rooms.get(String(req.params.code).trim());
  if (!room) return res.status(404).json({ error: 'not_found' });
  if (room.playerCount >= room.maxPlayers) {
    return res.status(409).json({ error: 'room_full' });
  }
  room.playerCount = Math.min(MAX_PLAYERS, room.playerCount + 1);
  room.updatedAt = Date.now();
  res.json(room);
});

app.patch('/api/rooms/:code', (req, res) => {
  pruneExpiredRooms();
  const room = rooms.get(String(req.params.code).trim());
  if (!room) return res.status(404).json({ error: 'not_found' });
  if (typeof req.body?.status === 'string') room.status = req.body.status;
  if (typeof req.body?.playerCount === 'number') {
    room.playerCount = Math.max(0, Math.min(MAX_PLAYERS, req.body.playerCount));
  }
  room.updatedAt = Date.now();
  res.json(room);
});

app.delete('/api/rooms/:code', (req, res) => {
  rooms.delete(String(req.params.code).trim());
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Apex Timberline running at http://localhost:${PORT}`);
});
