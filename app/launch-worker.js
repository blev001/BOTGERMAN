// Only public navigations. Never intercept authenticated requests or replay actions.
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.mode !== "navigate" || request.method !== "GET" ||
      url.origin !== self.location.origin || url.pathname !== "/") return;
  event.respondWith(openPage(request));
});

async function openPage(request) {
  for (const delay of [0, 500, 1500]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(request, {cache:"no-store", signal:controller.signal});
      if (response.status < 500 && response.status !== 408) {
        if (!response.ok) return response;
        // Include interrupted HTML downloads in the retry window.
        await response.clone().arrayBuffer();
        return response;
      }
    } catch {
      // The next fetch opens a fresh request after a network failure.
    } finally {
      clearTimeout(timer);
    }
  }
  return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Brezel Worlds</title><body style="font:18px system-ui;text-align:center;padding:12vh 1rem">
    <h2>Brezel Worlds</h2><p>Нет связи с сервером. Проверь интернет и попробуй ещё раз.</p>
    <button style="font:inherit;padding:12px" onclick="location.reload()">Повторить</button>
    <script>addEventListener("online",()=>location.reload(),{once:true})</script></body></html>`,
    {headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}});
}
