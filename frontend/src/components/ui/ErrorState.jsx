import Button from './Button';

const ErrorState = ({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Try again',
}) => (
  <div
    role="alert"
    className="flex flex-col items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 sm:flex-row sm:items-center"
  >
    <div>
      <p className="font-semibold">{title}</p>
      {message ? <p className="mt-0.5 text-rose-700">{message}</p> : null}
    </div>
    {onRetry ? (
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {retryLabel}
      </Button>
    ) : null}
  </div>
);

export default ErrorState;
