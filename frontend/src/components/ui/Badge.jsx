const VARIANT_CLASSES = {
  neutral: 'bg-slate-500/10 text-slate-300 border-slate-400/20',
  blue: 'bg-sky-400/10 text-sky-300 border-sky-400/20',
  indigo: 'bg-blue-500/12 text-blue-300 border-blue-400/20',
  emerald: 'bg-emerald-400/10 text-emerald-300 border-emerald-400/20',
  amber: 'bg-amber-400/10 text-amber-300 border-amber-400/20',
  rose: 'bg-red-400/10 text-red-300 border-red-400/20',
};

const Badge = ({ children, variant = 'neutral', className = '' }) => (
  <span
    className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium capitalize tabular-nums ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.neutral} ${className}`}
  >
    {children}
  </span>
);

export default Badge;
