import Button from './Button';

const ErrorState = ({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Try again',
}) => (
  <div
    role="alert"
    className="flex flex-col items-start justify-between gap-3 rounded-lg border border-red-400/20 bg-red-950/30 px-4 py-3 text-sm text-red-200 sm:flex-row sm:items-center"
  >
    <div>
      <p className="font-semibold">{title}</p>
      {message ? <p className="mt-0.5 text-red-300">{message}</p> : null}
    </div>
    {onRetry ? (
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {retryLabel}
      </Button>
    ) : null}
  </div>
);

export default ErrorState;
