# Ёлкино

Интернет-магазин новогодних игрушек: React + TypeScript + Vite на Cloudflare Workers, интерфейс на Material UI.

Пока это демо: заказы проверяются на сервере, но никуда не сохраняются, оплаты нет.

## Команды

- `npm run dev` — локальная разработка (Worker работает в workerd)
- `npm run build` — сборка и проверка типов
- `npm run preview` — просмотр собранной версии
- `npm run lint` — линтер

Деплой запускается Cloudflare автоматически после пуша в GitHub.

## Структура

- `shared/catalog.ts` — товары, цены и стоимость доставки
- `src/` — сайт на React; тема Material UI в `src/theme.ts`
- `worker/index.ts` — API: `GET /api/products`, `POST /api/orders`
- `cloudflare.config.ts` — настройки Cloudflare
