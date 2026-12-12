const LoadingState = ({ label = 'Loading...' }) => (
  <div role="status" aria-label={label} className="space-y-3 py-6">
    {[0, 1, 2].map((row) => (
      <div
        key={row}
        className="h-10 animate-pulse rounded-lg border border-[rgba(120,170,255,.10)] bg-[#101b2b]/70"
      />
    ))}
  </div>
);

export default LoadingState;
