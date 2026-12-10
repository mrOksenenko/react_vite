# react-vite

React + TypeScript + Vite на Cloudflare Workers (`@cloudflare/vite-plugin`).

## Команды

- `npm run dev` — локальная разработка (Worker работает в workerd)
- `npm run build` — сборка и проверка типов
- `npm run preview` — просмотр собранной версии
- `npm run deploy` — деплой в Cloudflare (сначала `npx cf auth login`)
- `npm run lint` — линтер

## Структура

- `src/` — React-приложение
- `worker/index.ts` — Worker, отвечает на `/api/*`
- `cloudflare.config.ts` — настройки Cloudflare
