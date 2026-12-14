import type { ReactNode } from 'react';

export interface SakugaButtonProps {
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'compact';
  href?: string;
  target?: string;
  rel?: string;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  isActive?: boolean;
  isNsfw?: boolean;
  className?: string;
  ariaLabel?: string;
  doneSignal?: number;
  onClick?: () => void;
}

export function SakugaButton({
  children,
  variant = 'primary',
  href,
  target,
  rel,
  type = 'button',
  disabled = false,
  isActive = false,
  isNsfw = false,
  className = '',
  ariaLabel,
  onClick,
}: SakugaButtonProps) {
  const classes = [
    'sakuga-btn',
    `sakuga-btn--${variant}`,
    isActive ? 'is-active' : '',
    isNsfw ? 'is-nsfw' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (href) {
    return (
      <a
        href={href}
        target={target}
        rel={rel}
        aria-label={ariaLabel}
        onClick={onClick}
        className={classes}
      >
        {children}
      </a>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled}
      aria-label={ariaLabel}
      onClick={onClick}
      className={classes}
    >
      {children}
    </button>
  );
}
