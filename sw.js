/* =====================================================================
 * FICHIER     : sw.js (Service Worker)
 * APPLICATION : Suivi respACC
 * VERSION     : 2.2
 * MIS À JOUR  : 14-12-2026
 *
 * RÔLE :
 *   - Assure la mise à jour automatique de l'application via une stratégie
 *     Network First (réseau prioritaire avec délai maximal de 3 secondes).
 *   - Met à jour le cache local uniquement sur les réponses valides (200 OK).
 *   - Permet le repli sur le cache en cas d'absence de réseau ou de délai
 *     dépassé, tout en laissant les données métier dans IndexedDB.
 *
 * REMARQUE :
 *   Avec la stratégie Network First, il n'est pas nécessaire d'incrémenter
 *   le nom du cache à chaque petit correctif de index.html. Changez
 *   CACHE_NAME uniquement si vous souhaitez isoler un nouveau cache de
 *   référence lors d'une évolution structurelle.
 * ===================================================================== */

const CACHE_NAME = "respacc-cache-v2.2";
const NETWORK_TIMEOUT_MS = 3000;

// Utiliser une stratégie Network First pour les pages HTML (index.html) :
// au lieu de servir le cache en priorité, sw.js tente d'abord fetch(e.request) sur le réseau,
// met le cache à jour avec la réponse reçue, et ne se rabat sur le cache que si 
// le réseau est indisponible (hors ligne).
// Ainsi, chaque déploiement sur GitHub Pages est récupéré automatiquement sans avoir à renommer le cache à chaque petit correctif.
// Garder le bouton Réinitialiser l'app seule comme filet de sécurité : si un poste ou un profil reste bloqué sur une ancienne version,
// ce bouton purge les caches et désenregistre le Service Worker sans toucher aux données d'IndexedDB

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(["./index.html"]))
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function fetchWithTimeout(request, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Network timeout")), timeoutMs);
    fetch(request)
      .then((response) => {
        clearTimeout(timer);
        resolve(response);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;

  e.respondWith(
    fetchWithTimeout(e.request, NETWORK_TIMEOUT_MS)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === "basic") {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(e.request, responseToCache));
        }
        return networkResponse;
      })
      .catch(() => caches.match(e.request))
  );
});