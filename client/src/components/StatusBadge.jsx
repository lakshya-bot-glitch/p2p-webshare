const STATUS_CONFIG = {
  idle: {
    label: "Ready",
    style: "bg-gray-800 text-gray-400 ring-gray-700",
    dot: "bg-gray-500",
  },
  waiting: {
    label: "Waiting for peer",
    style: "bg-amber-500/10 text-amber-400 ring-amber-500/30",
    dot: "bg-amber-400 animate-pulse",
  },
  connected: {
    label: "Connected",
    style: "bg-green-500/10 text-green-400 ring-green-500/30",
    dot: "bg-green-400",
  },
  transferring: {
    label: "Transferring",
    style: "bg-blue-500/10 text-blue-400 ring-blue-500/30",
    dot: "bg-blue-400 animate-pulse",
  },
  done: {
    label: "Complete",
    style: "bg-emerald-500/10 text-emerald-400 ring-emerald-500/30",
  },
  error: {
    label: "Error",
    style: "bg-red-500/10 text-red-400 ring-red-500/30",
    dot: "bg-red-400",
  },
};

function CheckIcon() {
  return (
    <svg
      className="h-3.5 w-3.5 text-emerald-400"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M5 13l4 4L19 7"
      />
    </svg>
  );
}

export function StatusBadge({ status = "idle" }) {
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG.idle;

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${config.style}`}
    >
      {status === "done" ? (
        <CheckIcon />
      ) : (
        <span
          className={`h-2 w-2 rounded-full ${config.dot}`}
        />
      )}

      {config.label}
    </span>
  );
}