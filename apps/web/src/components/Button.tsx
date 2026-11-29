import type * as React from 'react';
import { Link } from 'react-router';
import { tv, type VariantProps } from 'tailwind-variants';

/* The button: 44px, 600 14px, a hairline inside the fill, settles to
   0.97 on press, hover only where a fine pointer can hover. */
export const button = tv({
  base: [
    'relative inline-flex items-center justify-center gap-2 rounded-[var(--radius-button)] font-semibold whitespace-nowrap select-none',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0',
    'transition-[background-color,color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97]',
    'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]',
    'disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50',
  ],
  variants: {
    variant: {
      primary:
        'bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] hover:bg-[var(--accent-strong)]',
      secondary: 'bg-secondary text-foreground shadow-[inset_0_0_0_1px_var(--line)] hover:bg-accent',
      outline:
        'bg-transparent text-foreground shadow-[inset_0_0_0_1px_var(--line-strong)] hover:bg-secondary',
      ghost: 'bg-transparent text-foreground hover:bg-secondary',
      quiet: 'bg-transparent text-muted-foreground hover:bg-secondary hover:text-foreground',
      danger: 'bg-error text-[var(--on-accent)] hover:opacity-90 dark:text-[var(--bg)]',
      brand:
        'bg-brand text-[var(--on-brand)] hover:bg-[var(--brand-strong)] shadow-[inset_0_1px_0_rgb(255_255_255/0.14)]',
      hero: 'bg-transparent text-[var(--on-hero)] shadow-[inset_0_0_0_1px_rgb(240_242_244/0.35)] hover:bg-[rgb(240_242_244/0.08)]',
    },
    size: {
      sm: 'h-9 px-3 text-[13px] [&_svg]:size-4',
      md: 'h-11 px-4 text-sm [&_svg]:size-[18px]',
      lg: 'h-[52px] px-6 text-[15px] [&_svg]:size-5',
      icon: 'size-11 [&_svg]:size-5',
      'icon-sm': 'size-9 [&_svg]:size-[18px]',
    },
    block: { true: 'w-full' },
  },
  defaultVariants: { variant: 'secondary', size: 'md' },
});

type Variants = VariantProps<typeof button>;

export function Button({
  variant,
  size,
  block,
  className,
  pending,
  children,
  disabled,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & Variants & { pending?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={button({ variant, size, block, class: className })}
    >
      {pending ? <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" /> : null}
      {children}
    </button>
  );
}

export function ButtonLink({
  to,
  variant,
  size,
  block,
  className,
  children,
  ...rest
}: Omit<React.ComponentProps<typeof Link>, 'className'> & Variants & { className?: string }) {
  return (
    <Link to={to} {...rest} className={button({ variant, size, block, class: className })}>
      {children}
    </Link>
  );
}
