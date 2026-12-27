/** Вложенные страницы настроек: #/settings/<id>. Названия нужны шапке, поэтому лежат отдельно от ленивой страницы. */
export const SETTINGS_PAGES = {
  install: 'Установка',
  budget: 'План месяца',
  currencies: 'Валюты и курсы',
  expense: 'Категории расходов',
  income: 'Категории доходов',
  sync: 'Синхронизация',
  data: 'Резервная копия',
} as const

export type SettingsPage = keyof typeof SETTINGS_PAGES

export const isSettingsPage = (s: string): s is SettingsPage => s in SETTINGS_PAGES
