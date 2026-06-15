import { useCallback, useRef, useState } from 'react';
import { ProgressBar } from './ProgressBar';
import { StatusBadge } from './StatusBadge';

const MAX_FILE_SIZE = 50 * 1024 * 1024;

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DropZone({
  file,
  onFileSelect,
  roomId,
  progress,
  transferSpeed,
  connectionStatus,
  error,
}) {
  const inputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [validationError, setValidationError] = useState(null);
  const [copied, setCopied] = useState(false);

  const validateAndSelect = useCallback(
    (selectedFile) => {
      if (!selectedFile) return;

      if (selectedFile.size > MAX_FILE_SIZE) {
        setValidationError('File must be smaller than 50 MB.');
        onFileSelect(null);
        return;
      }

      setValidationError(null);
      onFileSelect(selectedFile);
    },
    [onFileSelect]
  );

  const handleDragEnter = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(true);
  };

  const handleDragLeave = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);

    const droppedFile = event.dataTransfer.files?.[0];
    validateAndSelect(droppedFile);
  };

  const handleInputChange = (event) => {
    const selectedFile = event.target.files?.[0];
    validateAndSelect(selectedFile);
    event.target.value = '';
  };

  const shareUrl = roomId
    ? `${window.location.origin}${window.location.pathname}?room=${roomId}`
    : '';

  const handleCopyLink = async () => {
    if (!shareUrl) return;

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setValidationError('Unable to copy link. Please copy it manually.');
    }
  };

  const showTransferUI =
    connectionStatus === 'waiting' ||
    connectionStatus === 'connected' ||
    connectionStatus === 'transferring' ||
    connectionStatus === 'done' ||
    connectionStatus === 'error';

  const displayError = validationError || error;

  return (
    <div className="w-full max-w-xl space-y-6">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition-colors ${
          dragActive
            ? 'border-blue-400 bg-blue-500/10'
            : 'border-gray-700 bg-gray-800/50 hover:border-gray-600 hover:bg-gray-800'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          onChange={handleInputChange}
        />

        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gray-800 ring-1 ring-gray-700">
          <svg
            className="h-7 w-7 text-blue-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
            />
          </svg>
        </div>

        <p className="text-lg font-medium text-gray-100">
          Drop a file here, or click to browse
        </p>
        <p className="mt-2 text-sm text-gray-500">Maximum file size: 50 MB</p>
      </div>

      {displayError && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {displayError}
        </div>
      )}

      {file && (
        <div className="rounded-xl border border-gray-800 bg-gray-800/60 px-5 py-4 text-left">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
            Selected file
          </p>
          <p className="mt-1 truncate text-sm font-medium text-gray-100">
            {file.name}
          </p>
          <p className="mt-1 text-sm text-gray-400">{formatFileSize(file.size)}</p>
        </div>
      )}

      {roomId && (
        <div className="rounded-xl border border-gray-800 bg-gray-800/60 p-5 text-left">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
            Share link
          </p>
          <p className="mt-2 break-all font-mono text-sm text-blue-400">{shareUrl}</p>
          <button
            type="button"
            onClick={handleCopyLink}
            className="mt-4 inline-flex items-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500"
          >
            {copied ? 'Copied!' : 'Copy to clipboard'}
          </button>
        </div>
      )}

      {showTransferUI && (
        <div className="space-y-4 rounded-xl border border-gray-800 bg-gray-800/60 p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-300">Transfer status</p>
            <StatusBadge status={connectionStatus} />
          </div>
          <ProgressBar progress={progress} transferSpeed={transferSpeed} />
        </div>
      )}
    </div>
  );
}
