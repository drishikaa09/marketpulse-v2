const VARIANT_CLASSES = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  blue: 'bg-sky-50 text-sky-700 border-sky-200',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
};

const Badge = ({ children, variant = 'neutral', className = '' }) => (
  <span
    className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium capitalize tabular-nums ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.neutral} ${className}`}
  >
    {children}
  </span>
);

export default Badge;
