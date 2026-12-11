const LoadingState = ({ label = 'Loading...' }) => (
  <div
    role="status"
    aria-live="polite"
    className="flex flex-col items-center justify-center gap-3 py-10 text-center"
  >
    <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
    <p className="text-sm font-medium text-slate-600">{label}</p>
  </div>
);

export default LoadingState;
