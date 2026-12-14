import { Tabs } from '@mantine/core';
import { useLocation, useNavigate } from 'react-router-dom';

/** Разделы админки: вкладки ведут на свои маршруты. */
const adminSections = [
  { path: '/admin/event-types', label: 'Типы встреч' },
  { path: '/admin/schedule', label: 'Рабочее время' },
  { path: '/admin/bookings', label: 'Предстоящие записи' },
];

/** Вкладки админских разделов; открытый раздел определяется текущим путём. */
export function AdminTabs() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  return (
    <Tabs
      value={pathname}
      onChange={(value) => {
        if (value) {
          void navigate(value);
        }
      }}
    >
      <Tabs.List>
        {adminSections.map((section) => (
          <Tabs.Tab key={section.path} value={section.path}>
            {section.label}
          </Tabs.Tab>
        ))}
      </Tabs.List>
    </Tabs>
  );
}
