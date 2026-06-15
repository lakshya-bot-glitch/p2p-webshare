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

  socket.on('file-chunk', ({ roomId, index, chunk, name, size, type }) => {
    const room = rooms.get(roomId);
    if (!room || socket.id !== room.sender) {
      return;
    }

    relayToReceiver(roomId, 'file-chunk', {
      index,
      chunk,
      ...(index === 0 ? { name, size, type } : {}),
    });
  });

  socket.on('file-done', ({ roomId, name, size, type, totalChunks }) => {
    const room = rooms.get(roomId);
    if (!room || socket.id !== room.sender) {
      return;
    }

    relayToReceiver(roomId, 'file-done', {
      name,
      size,
      type,
      totalChunks,
    });
    console.log(`File transfer complete in room: ${roomId}`);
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
