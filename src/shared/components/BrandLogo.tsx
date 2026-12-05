import logoUrl from "../../../images/logo.png";

interface BrandLogoProps {
  className?: string;
  href?: string;
  ariaLabel?: string;
  onClick?: () => void;
}

export function BrandLogo({ className = "", href, ariaLabel = "BreadCrumbs", onClick }: BrandLogoProps) {
  const classes = `brand-lockup ${className}`.trim();
  const image = <img className="brand-logo-image" src={logoUrl} alt="BreadCrumbs" />;

  return href ? (
    <a
      className={classes}
      href={href}
      aria-label={ariaLabel}
      onClick={(event) => {
        if (onClick) {
          event.preventDefault();
          onClick();
        }
      }}
    >
      {image}
    </a>
  ) : (
    <div className={classes} aria-label={ariaLabel}>{image}</div>
  );
}
