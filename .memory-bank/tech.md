# Техника

TypeScript, Three.js, Vite. После `npm ci` запускаем `npm run dev`. Команда `npm run build` проверяет типы и сборку. Сцена МКС в src/station.ts загружается по запросу.

Харнесс использует Git и Python 3 со стандартной библиотекой.
Codex читает AGENTS.md, навыки из .agents/skills и настройки из .codex/hooks.json.
Проверка из корня проекта — `python3 .codex/test_hooks.py`.
Зависимости распознавания речи устанавливаются отдельно при первом запуске `$transcribe`.
