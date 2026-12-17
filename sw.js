/* Conferência de Rebanho — service worker
   - guarda o app no celular para abrir sem internet
   - recebe o relatório .xlsx pelo "Compartilhar" do WhatsApp */
var VERSAO = 'rebanho-v1';
var ARQUIVOS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
var CAIXA_RECEBIDO = 'rebanho-recebido';

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSAO).then(function (c) { return c.addAll(ARQUIVOS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSAO && k !== CAIXA_RECEBIDO; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Arquivo compartilhado pelo WhatsApp
  if (req.method === 'POST' && /\/receber\/?$/.test(url.pathname)) {
    e.respondWith((async function () {
      try {
        var form = await req.formData();
        var f = form.get('arquivo');
        if (f && typeof f !== 'string') {
          var c = await caches.open(CAIXA_RECEBIDO);
          await c.put('./recebido', new Response(f, { headers: {
            'Content-Type': f.type || 'application/octet-stream',
            'X-Nome': encodeURIComponent(f.name || 'relatorio.xlsx')
          } }));
        }
      } catch (err) {}
      return Response.redirect(new URL('./?recebido=1', self.registration.scope).href, 303);
    })());
    return;
  }

  if (req.method !== 'GET') return;

  // Mostra o que está guardado na hora (funciona sem sinal) e atualiza por trás quando houver internet
  e.respondWith(caches.open(VERSAO).then(function (c) {
    var chave = req.mode === 'navigate' ? './index.html' : req;
    return c.match(chave, { ignoreSearch: true }).then(function (guardado) {
      var rede = fetch(req).then(function (resp) {
        if (resp && resp.ok) c.put(chave, resp.clone());
        return resp;
      }).catch(function () { return guardado; });
      return guardado || rede;
    });
  }));
});
