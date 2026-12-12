const VARIANT_CLASSES = {
  primary:
    'border border-cyan-300/30 bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 hover:brightness-110 focus-visible:ring-cyan-300 disabled:opacity-50',
  secondary:
    'border border-[#78aaff]/20 bg-[#101b2b]/90 text-slate-200 hover:border-cyan-300/30 hover:bg-[#152438] focus-visible:ring-cyan-300/50 disabled:text-slate-500',
  ghost:
    'text-slate-400 hover:bg-cyan-400/8 hover:text-cyan-200 focus-visible:ring-cyan-300/40',
  danger:
    'bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-500 disabled:bg-rose-300',
};

const SIZE_CLASSES = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm',
};

const Button = ({
  children,
  type = 'button',
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  ...props
}) => (
  <button
    type={type}
    disabled={disabled || loading}
    className={`inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary} ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
    {...props}
  >
    {loading ? 'Please wait...' : children}
  </button>
);

export default Button;
