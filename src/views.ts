// Модуль выполняется один раз на загрузку страницы, а не при каждом старте полёта.
const endpoint = import.meta.env.VITE_VIEW_ENDPOINT
if (import.meta.env.PROD && location.origin === 'https://soyuzdock.ru' && endpoint) {
  void fetch(endpoint, {
    method: 'POST',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    keepalive: true,
  }).catch(() => {
    // Недоступность счётчика не должна мешать игре.
  })
}
