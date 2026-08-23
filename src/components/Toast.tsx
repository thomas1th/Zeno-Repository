'use client';

interface ToastProps {
  message: string | null;
  onClick?: () => void;
}

export default function Toast({ message, onClick }: ToastProps) {
  if (!message) return null;

  return (
    <div
      id="toast"
      className="toast"
      role="status"
      aria-live="polite"
      onClick={onClick}
      style={onClick ? { cursor: 'pointer' } : undefined}
    >
      {message}
    </div>
  );
}
