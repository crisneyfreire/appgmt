
// ============================================
// SERVICE WORKER - GESTOR DE MANUTENÇÃO
// ============================================

const CACHE_NAME = 'gestor-manutencao-v1';
const urlsToCache = [
  '/gestor-manutencao/',
  '/gestor-manutencao/painel.html',
  '/gestor-manutencao/equipamentos.html',
  '/gestor-manutencao/calendario.html',
  '/gestor-manutencao/mapa-visual.html',
  '/gestor-manutencao/ordens-servico.html',
  '/gestor-manutencao/os-detalhe.html',
  '/gestor-manutencao/contratos.html',
  '/gestor-manutencao/alertas.html',
  '/gestor-manutencao/historico.html',
  '/gestor-manutencao/firebase-config.js',
  '/gestor-manutencao/manifest.json',
  'https://www.gstatic.com/firebasejs/9.22.0/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore-compat.js',
  'https://www.gstatic.com/firebasejs/9.22.0/firebase-storage-compat.js',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css'
];

// Instalação
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('Cache aberto');
        return cache.addAll(urlsToCache);
      })
  );
});

// Interceptar requisições
self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request)
      .then(response => {
        if (response) {
          return response;
        }

        const fetchRequest = event.request.clone();

        return fetch(fetchRequest).then(response => {
          if (!response || response.status !== 200 || response.type !== 'basic') {
            return response;
          }

          const responseToCache = response.clone();

          caches.open(CACHE_NAME)
            .then(cache => {
              cache.put(event.request, responseToCache);
            });

          return response;
        });
      })
  );
});

// Ativação e limpeza
self.addEventListener('activate', event => {
  const cacheWhitelist = [CACHE_NAME];
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheWhitelist.indexOf(cacheName) === -1) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
});

// Sincronização em segundo plano
self.addEventListener('sync', event => {
  if (event.tag === 'sync-manutencao') {
    event.waitUntil(sincronizarDadosOffline());
  }
});

async function sincronizarDadosOffline() {
  try {
    const cache = await caches.open('offline-dados');
    const keys = await cache.keys();
    
    for (const request of keys) {
      const response = await cache.match(request);
      const dados = await response.json();
      
      // Tentar enviar para o Firebase (via API)
      const fetchResponse = await fetch('/api/sincronizar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dados)
      });
      
      if (fetchResponse.ok) {
        await cache.delete(request);
      }
    }
  } catch (error) {
    console.error('Erro na sincronização:', error);
  }
}

// Notificações push
self.addEventListener('push', event => {
  let data = {};
  
  if (event.data) {
    data = event.data.json();
  }
  
  const options = {
    body: data.body || 'Nova manutenção programada',
    icon: 'assets/icon-192x192.png',
    badge: 'assets/icon-72x72.png',
    vibrate: [200, 100, 200],
    data: {
      url: data.url || '/gestor-manutencao/calendario.html'
    },
    actions: [
      {
        action: 'abrir',
        title: 'Visualizar'
      },
      {
        action: 'fechar',
        title: 'Fechar'
      }
    ]
  };

  event.waitUntil(
    self.registration.showNotification(
      data.title || 'Gestor de Manutenção', 
      options
    )
  );
});

// Clique na notificação
self.addEventListener('notificationclick', event => {
  event.notification.close();
  
  if (event.action === 'abrir') {
    event.waitUntil(
      clients.openWindow(event.notification.data.url)
    );
  }
});

