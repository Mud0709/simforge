/** The mark from the browser tab's icon: a ball at the end of its path. */
export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" />
      <path d="M5 25Q15 -5 25 21" />
      <circle cx="25.5" cy="22" r="4" />
    </svg>
  );
}
