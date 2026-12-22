const site = 'https://soyuzdock.ru'

export default {
  async fetch(request, { DB }) {
    const url = new URL(request.url)
    if (url.pathname !== '/view' || url.search || request.method !== 'POST') {
      return new Response(null, { status: 404 })
    }
    if (request.headers.get('Origin') !== site) {
      return new Response(null, { status: 403 })
    }
    // У пустого POST в Workers может быть поток нулевой длины вместо null.
    if (request.body && !(await request.body.getReader().read()).done) {
      return new Response(null, { status: 400 })
    }

    // Одновременные открытия страницы увеличивают одну строку без отдельного чтения.
    await DB.prepare(`
      INSERT INTO daily_views (day, views) VALUES (date('now', '+3 hours'), 1)
      ON CONFLICT(day) DO UPDATE SET views = views + 1
    `).run()
    return new Response(null, {
      status: 204,
      headers: { 'Access-Control-Allow-Origin': site, 'Cache-Control': 'no-store' },
    })
  },
}
