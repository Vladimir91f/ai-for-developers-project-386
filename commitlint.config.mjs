/**
 * Conventional Commits проверяются в движке commitlint.
 *
 * Сообщение текущего коммита проверяет хук `commit-msg` в hk.pkl, диапазон
 * коммитов — шаг `commits` в `mise run check` (scripts/check-commits.mjs).
 * Типы коммитов — стандартный набор config-conventional.
 */
export default {
  extends: ['@commitlint/config-conventional'],
};
