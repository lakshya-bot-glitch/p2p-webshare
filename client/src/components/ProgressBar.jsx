export function ProgressBar({ progress = 0, transferSpeed = 0 }) {
  const safeProgress = Math.min(100, Math.max(0, Number(progress) || 0));

  console.log('Progress:', safeProgress);

  return (
    <div className="w-full rounded-2xl border border-gray-800 bg-gray-900 p-4 shadow-lg">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-medium text-gray-400">
          Transfer Progress
        </span>

        <span className="text-sm font-semibold text-white">
          {safeProgress.toFixed(0)}%
        </span>
      </div>

      <div
        className="overflow-hidden rounded-full bg-gray-800"
        style={{ height: '12px', width: '100%' }}
      >
        <div
          className="rounded-full bg-gradient-to-r from-blue-500 via-sky-500 to-cyan-400"
          style={{
            height: '12px',
            width: `${safeProgress}%`,
            transition: 'width 0.3s ease-out',
          }}
        />
      </div>

      <div className="mt-3 text-sm text-gray-400">
        Speed:{" "}
        <span className="font-medium text-blue-400">
          {transferSpeed > 0
            ? `${Number(transferSpeed).toFixed(2)} MB/s`
            : "Waiting..."}
        </span>
      </div>
    </div>
  );
}