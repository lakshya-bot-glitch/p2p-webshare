import { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';

const CHUNK_SIZE = 64 * 1024;
const SERVER_URL = import.meta.env.VITE_SERVER_URL;

const computeSHA256 = async (arrayBuffer) => {
  const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
};

/** @typedef {'idle'|'waiting'|'connected'|'transferring'|'done'|'error'} ConnectionStatus */

/**
 * @param {{ isSender: boolean, roomId: string | null, file: File | null }} options
 */
export function useWebRTC({ isSender, roomId: inputRoomId, file }) {
  const [progress, setProgress] = useState(0);
  const [transferSpeed, setTransferSpeed] = useState(0);
  /** @type {[ConnectionStatus, import('react').Dispatch<import('react').SetStateAction<ConnectionStatus>>]} */
  const [connectionStatus, setConnectionStatus] = useState('idle');
  const [roomId, setRoomId] = useState(inputRoomId);
  const [error, setError] = useState(null);

  const socketRef = useRef(null);
  const activeRoomIdRef = useRef(null);
  const fileRef = useRef(file);
  const receiverJoinedRef = useRef(false);
  const transferStartedRef = useRef(false);
  const isSenderRef = useRef(isSender);
  const inputRoomIdRef = useRef(inputRoomId);
  const speedTrackerRef = useRef({ bytes: 0, lastTime: Date.now() });
  const receiveStateRef = useRef({
    chunks: [],
    totalSize: 0,
    received: 0,
    fileName: 'download',
    fileType: 'application/octet-stream',
  });

  fileRef.current = file;

  const resetSpeedTracker = useCallback(() => {
    speedTrackerRef.current = { bytes: 0, lastTime: Date.now() };
    setTransferSpeed(0);
  }, []);

  const updateTransferSpeed = useCallback((bytesAdded) => {
    const tracker = speedTrackerRef.current;
    tracker.bytes += bytesAdded;
    const now = Date.now();
    const elapsed = (now - tracker.lastTime) / 1000;

    if (elapsed >= 0.25) {
      const mbPerSecond = tracker.bytes / (1024 * 1024) / elapsed;
      setTransferSpeed(Number(mbPerSecond.toFixed(2)));
      tracker.bytes = 0;
      tracker.lastTime = now;
    }
  }, []);

  const setFailure = useCallback((message) => {
    setConnectionStatus('error');
    setError(message);
  }, []);

  const readFileChunk = useCallback((targetFile, offset) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      const slice = targetFile.slice(offset, offset + CHUNK_SIZE);

      reader.onload = () => resolve(/** @type {ArrayBuffer} */ (reader.result));
      reader.onerror = () => reject(reader.error ?? new Error('Failed to read file chunk'));
      reader.readAsArrayBuffer(slice);
    });
  }, []);

  const toArrayBuffer = useCallback((data) => {
    if (data instanceof ArrayBuffer) {
      return data;
    }

    if (ArrayBuffer.isView(data)) {
      return data.buffer.slice(
        data.byteOffset,
        data.byteOffset + data.byteLength
      );
    }

    return null;
  }, []);

  const triggerDownload = useCallback((blob, fileName) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  }, []);

  const sendFile = useCallback(
    async (socket, targetFile, currentRoomId) => {
      setConnectionStatus('transferring');
      resetSpeedTracker();

      const fileBuffer = await targetFile.arrayBuffer();
      const fileHash = await computeSHA256(fileBuffer);

      let offset = 0;
      let index = 0;

      while (offset < targetFile.size) {
        const chunk = await readFileChunk(targetFile, offset);

        socket.emit('file-chunk', {
          roomId: currentRoomId,
          index,
          chunk,
          ...(index === 0
            ? {
                name: targetFile.name,
                size: targetFile.size,
                type: targetFile.type || 'application/octet-stream',
              }
            : {}),
        });

        offset += chunk.byteLength;
        index += 1;
        updateTransferSpeed(chunk.byteLength);
        setProgress(Math.min(100, Math.round((offset / targetFile.size) * 100)));
      }

      socket.emit('file-done', {
        roomId: currentRoomId,
        name: targetFile.name,
        size: targetFile.size,
        type: targetFile.type || 'application/octet-stream',
        totalChunks: index,
        hash: fileHash,
      });

      setProgress(100);
      setConnectionStatus('done');
    },
    [readFileChunk, resetSpeedTracker, updateTransferSpeed]
  );

  const handleFileChunk = useCallback(
    ({ index, chunk, name, size, type }) => {
      const buffer = toArrayBuffer(chunk);
      if (!buffer) {
        return;
      }

      const state = receiveStateRef.current;

      if (index === 0) {
        state.chunks = [];
        state.received = 0;
        state.totalSize = size ?? 0;
        state.fileName = name ?? 'download';
        state.fileType = type ?? 'application/octet-stream';
        setConnectionStatus('transferring');
        resetSpeedTracker();
      }

      state.chunks.push(buffer);
      state.received += buffer.byteLength;

      if (state.totalSize > 0) {
        setProgress(Math.min(100, Math.round((state.received / state.totalSize) * 100)));
      }

      updateTransferSpeed(buffer.byteLength);
    },
    [resetSpeedTracker, toArrayBuffer, updateTransferSpeed]
  );

  const handleFileDone = useCallback(
    async ({ name, size, type, totalChunks, hash }) => {
      const state = receiveStateRef.current;
      const chunks = state.chunks.slice(0, totalChunks);
      const blob = new Blob(chunks, {
        type: type ?? state.fileType ?? 'application/octet-stream',
      });

      if (size && blob.size !== size) {
        setFailure('File size mismatch');
        return;
      }

      if (hash) {
        const buffer = await blob.arrayBuffer();
        const computedHash = await computeSHA256(buffer);
        if (computedHash !== hash) {
          setFailure('File integrity check failed. Data may be corrupted.');
          return;
        }
      }

      triggerDownload(blob, name ?? state.fileName ?? 'download');
      setProgress(100);
      setConnectionStatus('done');
    },
    [setFailure, triggerDownload]
  );

  const handlersRef = useRef({});

  handlersRef.current = {
    sendFile,
    handleFileChunk,
    handleFileDone,
    setFailure,
  };

  const tryStartSenderTransfer = useCallback(() => {
    if (
      !isSenderRef.current ||
      !receiverJoinedRef.current ||
      !fileRef.current ||
      transferStartedRef.current
    ) {
      return;
    }

    const socket = socketRef.current;
    const currentRoomId = activeRoomIdRef.current;

    if (!socket || !currentRoomId) {
      return;
    }

    transferStartedRef.current = true;

    sendFile(socket, fileRef.current, currentRoomId).catch((sendError) => {
      transferStartedRef.current = false;
      setFailure(sendError.message ?? 'Failed to send file');
    });
  }, [sendFile, setFailure]);

  const tryStartSenderTransferRef = useRef(tryStartSenderTransfer);
  tryStartSenderTransferRef.current = tryStartSenderTransfer;

  useEffect(() => {
    if (!SERVER_URL) {
      setFailure('VITE_SERVER_URL is not configured');
      return undefined;
    }

    const sender = isSenderRef.current;
    const joinRoomId = inputRoomIdRef.current;

    if (!sender && !joinRoomId) {
      return undefined;
    }

    setProgress(0);
    setError(null);
    setConnectionStatus('waiting');
    receiveStateRef.current = {
      chunks: [],
      totalSize: 0,
      received: 0,
      fileName: 'download',
      fileType: 'application/octet-stream',
    };
    speedTrackerRef.current = { bytes: 0, lastTime: Date.now() };
    setTransferSpeed(0);
    receiverJoinedRef.current = false;
    transferStartedRef.current = false;

    const socket = io(SERVER_URL);
    socketRef.current = socket;

    socket.on('connect_error', (connectError) => {
      handlersRef.current.setFailure(
        connectError.message ?? 'Unable to connect to signaling server'
      );
    });

    socket.on('room-created', ({ roomId: createdRoomId }) => {
      activeRoomIdRef.current = createdRoomId;
      setRoomId(createdRoomId);
      setConnectionStatus('waiting');
    });

    socket.on('room-error', ({ message }) => {
      handlersRef.current.setFailure(message ?? 'Unable to join room');
    });

    socket.on('room-joined', () => {
      setConnectionStatus('connected');
    });

    socket.on('peer-joined', () => {
      receiverJoinedRef.current = true;
      setConnectionStatus('connected');
      tryStartSenderTransferRef.current();
    });

    socket.on('file-chunk', (payload) => {
      handlersRef.current.handleFileChunk(payload);
    });

    socket.on('file-done', (payload) => {
      handlersRef.current.handleFileDone(payload);
    });

    socket.on('peer-disconnected', () => {
      handlersRef.current.setFailure('Peer disconnected');
    });

    if (sender) {
      socket.emit('create-room');
    } else {
      activeRoomIdRef.current = joinRoomId;
      setRoomId(joinRoomId);
      socket.emit('join-room', { roomId: joinRoomId });
    }

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      activeRoomIdRef.current = null;
      receiverJoinedRef.current = false;
      transferStartedRef.current = false;
    };
  }, [setFailure]);

  useEffect(() => {
    fileRef.current = file;

    if (!isSenderRef.current || !file) {
      return;
    }

    tryStartSenderTransferRef.current();
  }, [file]);

  return {
    progress,
    transferSpeed,
    connectionStatus,
    roomId,
    error,
  };
};
