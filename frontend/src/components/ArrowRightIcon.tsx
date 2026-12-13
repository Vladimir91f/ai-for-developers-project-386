type ArrowRightIconProps = {
  /** Размер иконки в пикселях. */
  size?: number;
};

/** Стрелка вправо: подсказывает, что кнопка ведёт на другую страницу. */
export function ArrowRightIcon({ size = 18 }: ArrowRightIconProps) {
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
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}
