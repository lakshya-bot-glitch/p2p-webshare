import { useMemo, useState } from 'react';
import { DropZone } from './components/DropZone';
import { ProgressBar } from './components/ProgressBar';
import { StatusBadge } from './components/StatusBadge';
import { useWebRTC } from './hooks/useWebRTC';

function getRoomIdFromUrl() {
  return new URLSearchParams(window.location.search).get('room');
}

function ReceiverView({ roomId }) {
  const { progress, transferSpeed, connectionStatus, error } = useWebRTC({
    isSender: false,
    roomId,
    file: null,
  });

  const statusMessage = useMemo(() => {
    switch (connectionStatus) {
      case 'waiting':
        return 'Waiting for sender…';
      case 'connected':
        return 'Connected. Preparing transfer…';
      case 'transferring':
        return 'Receiving file…';
      case 'done':
        return 'Download complete. Check your downloads folder.';
      case 'error':
        return error ?? 'Something went wrong.';
      default:
        return 'Connecting…';
    }
  }, [connectionStatus, error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-900 px-6 py-12">
      <div className="w-full max-w-lg space-y-8 text-center">
        <div>
          <p className="text-sm font-medium uppercase tracking-widest text-blue-400">
            P2P WebShare
          </p>
          <h1 className="mt-3 text-3xl font-semibold text-white">Receive a file</h1>
          <p className="mt-2 text-sm text-gray-400">
            Room <span className="font-mono text-gray-300">{roomId}</span>
          </p>
        </div>

        <div className="rounded-2xl border border-gray-800 bg-gray-800/50 p-8">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-gray-800 ring-1 ring-gray-700">
            {connectionStatus === 'done' ? (
              <svg
                className="h-8 w-8 text-emerald-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            ) : connectionStatus === 'error' ? (
              <svg
                className="h-8 w-8 text-red-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
                />
              </svg>
            ) : (
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-blue-400" />
            )}
          </div>

          <p className="text-lg text-gray-200">{statusMessage}</p>
          <div className="mt-4 flex justify-center">
            <StatusBadge status={connectionStatus} />
          </div>

          {(connectionStatus === 'transferring' ||
            connectionStatus === 'connected' ||
            connectionStatus === 'done') && (
            <div className="mt-6">
              <ProgressBar progress={progress} transferSpeed={transferSpeed} />
            </div>
          )}
        </div>

        <a
          href={window.location.pathname}
          className="inline-block text-sm text-gray-500 transition-colors hover:text-blue-400"
        >
          Send a file instead
        </a>
      </div>
    </div>
  );
}

function SenderView() {
  const [file, setFile] = useState(null);

  const { progress, transferSpeed, connectionStatus, roomId, error } = useWebRTC({
    isSender: true,
    roomId: null,
    file,
  });

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-900 px-6 py-12">
      <div className="w-full max-w-xl space-y-8 text-center">
        <div>
          <p className="text-sm font-medium uppercase tracking-widest text-blue-400">
            P2P WebShare
          </p>
          <h1 className="mt-3 text-3xl font-semibold text-white">Share a file</h1>
          <p className="mt-2 text-sm text-gray-400">
            Send files to another browser using a share link.
          </p>
        </div>

        <DropZone
          file={file}
          onFileSelect={setFile}
          roomId={roomId}
          progress={progress}
          transferSpeed={transferSpeed}
          connectionStatus={connectionStatus}
          error={error}
        />

        <p className="text-xs text-gray-600">
          Select a file to generate a share link, then send it to the recipient.
        </p>
      </div>
    </div>
  );
}

export default function App() {
  const roomId = getRoomIdFromUrl();

  if (roomId) {
    return <ReceiverView roomId={roomId} />;
  }

  return <SenderView />;
}
