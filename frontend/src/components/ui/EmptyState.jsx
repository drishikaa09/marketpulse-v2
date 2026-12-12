const EmptyState = ({
  title = 'No records found',
  description,
  action,
}) => (
  <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
    <p className="text-sm font-semibold text-slate-100">{title}</p>
    {description ? (
      <p className="max-w-md text-sm text-slate-400">{description}</p>
    ) : null}
    {action ? <div className="mt-2">{action}</div> : null}
  </div>
);

export default EmptyState;
