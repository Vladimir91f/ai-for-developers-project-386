type CalendarIconProps = {
  /** Размер иконки в пикселях. */
  size?: number;
};

/** Иконка календаря: подсказывает, что сервис про встречи и время. */
export function CalendarIcon({ size = 20 }: CalendarIconProps) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M8 3v4" />
      <path d="M16 3v4" />
      <path d="M3 11h18" />
    </svg>
  );
}
