/**
 * LeadHunter mark: a target ring cut by the amber audit sweep, with the
 * red hot-lead square at its centre. This is the small-size cut (heavier
 * sweep and ring), tuned for 16 to 48 px. Masters live in public/brand/svg.
 */
export function LogoMark({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path
        fill="#ededed"
        d="M152,26.81A104,104 0 1 0 152,229.19L152,191.62A68,68 0 1 1 152,64.38ZM194,47.63A104,104 0 0 1 194,208.37L194,144.37A68,68 0 0 0 194,111.63Z"
      />
      <path className="logo-sweep" fill="#f5a524" d="M159,12h28v232h-28Z" />
      <path fill="#e5484d" d="M100,100h56v56h-56Z" />
    </svg>
  );
}
