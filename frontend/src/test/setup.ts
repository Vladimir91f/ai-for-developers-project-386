import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Без этого React Testing Library не размонтирует компоненты между тестами
// и `screen` находит элементы из предыдущих рендеров.
afterEach(cleanup);
