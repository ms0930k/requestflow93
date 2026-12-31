export function BrandMark({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="2"
        y="2"
        width="20"
        height="20"
        rx="5"
        className="fill-[var(--accent)]"
      />
      <path
        d="M7.5 12.5L10.5 15.5L16.5 9"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-[var(--accent-fg)]"
      />
    </svg>
  );
}

export function btnClass(
  variant: "primary" | "secondary" | "destructive" | "success" = "secondary",
  size: "sm" | "md" = "md"
): string {
  const base =
    "inline-flex items-center justify-center gap-1.5 font-medium whitespace-nowrap rounded-md transition-all duration-150 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer";
  const sizing = size === "sm" ? "h-8 px-3 text-xs" : "h-9 px-3.5 text-sm";
  const styles =
    variant === "primary"
      ? "bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 shadow-[var(--shadow-sm)]"
      : variant === "destructive"
        ? "bg-rose-600 text-white hover:bg-rose-700 shadow-[var(--shadow-sm)]"
        : variant === "success"
          ? "bg-emerald-700 text-white hover:bg-emerald-800 shadow-[var(--shadow-sm)]"
          : "border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] hover:bg-[var(--surface-muted)] hover:border-[var(--border-strong)] shadow-[var(--shadow-sm)]";
  return `${base} ${sizing} ${styles}`;
}
