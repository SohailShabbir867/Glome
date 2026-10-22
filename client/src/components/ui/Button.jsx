import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary: 'bg-forest text-white hover:bg-forest-light active:bg-forest-dark',
  accent: 'bg-caramel text-white hover:bg-caramel-hover',
  outline: 'border border-line bg-white text-forest hover:border-forest hover:bg-cream',
  ghost: 'text-forest hover:bg-forest/5',
  danger: 'bg-danger text-white hover:bg-[#962c23]',
  soft: 'bg-forest/[0.06] text-forest hover:bg-forest/10',
};

const SIZES = {
  sm: 'h-9 px-3.5 text-sm gap-1.5',
  md: 'h-11 px-5 text-sm gap-2',
  lg: 'h-12 px-7 text-base gap-2',
  icon: 'h-10 w-10 justify-center',
};

// A 44px minimum touch target on phones comes from the md size; sm is for dense desktop tables.
const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', loading = false, disabled, className = '', as, to, children, ...props },
  ref,
) {
  const cls = `inline-flex items-center justify-center rounded-full font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${className}`;

  if (to) {
    return (
      <Link ref={ref} to={to} className={cls} {...props}>
        {children}
      </Link>
    );
  }
  const Tag = as || 'button';
  return (
    <Tag
      ref={ref}
      type={Tag === 'button' ? props.type || 'button' : undefined}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cls}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </Tag>
  );
});

export default Button;
