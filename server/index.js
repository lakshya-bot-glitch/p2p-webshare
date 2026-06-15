const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { randomUUID } = require('crypto');

const app = express();
app.use(cors());
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  maxHttpBufferSize: 1e8,
});

// Map: roomId -> { sender: socketId, receiver: socketId | null }
const rooms = new Map();

function relayToReceiver(roomId, event, payload) {
  const room = rooms.get(roomId);
  if (!room?.receiver) {
    return;
  }
  io.to(room.receiver).emit(event, payload);
}

app.get('/', (req, res) => res.send('P2P WebShare Signaling Server'));

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('create-room', () => {
    const roomId = randomUUID().slice(0, 8).toUpperCase();
    rooms.set(roomId, { sender: socket.id, receiver: null });
    socket.join(roomId);
    socket.emit('room-created', { roomId });
    console.log(`Room created: ${roomId}`);
  });

  socket.on('join-room', ({ roomId }) => {
    const room = rooms.get(roomId);
    if (!room) {
      socket.emit('room-error', { message: 'Room not found' });
      return;
    }

    if (room.receiver) {
      socket.emit('room-error', { message: 'Room already has a receiver' });
      return;
    }

    room.receiver = socket.id;
    socket.join(roomId);
    socket.emit('room-joined', { roomId });
    io.to(room.sender).emit('peer-joined', { roomId });
    console.log(`Receiver joined room: ${roomId}`);
  });

  socket.on('offer', ({ roomId, offer }) => {
    const room = rooms.get(roomId);
    if (!room || socket.id !== room.sender) return;
    relayToReceiver(roomId, 'offer', { offer });
  });

  socket.on('answer', ({ roomId, answer }) => {
    const room = rooms.get(roomId);
    if (!room || socket.id !== room.receiver) return;
    io.to(room.sender).emit('answer', { answer });
  });

  socket.on('ice-candidate', ({ roomId, candidate }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    
    const target = socket.id === room.sender ? room.receiver : room.sender;
    if (target) {
      io.to(target).emit('ice-candidate', { candidate });
    }
  });

  socket.on('disconnect', () => {
    for (const [roomId, room] of rooms.entries()) {
      if (room.sender === socket.id || room.receiver === socket.id) {
        const otherId = room.sender === socket.id ? room.receiver : room.sender;
        if (otherId) {
          io.to(otherId).emit('peer-disconnected');
        }
        rooms.delete(roomId);
      }
    }
    console.log('Client disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
