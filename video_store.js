/**
 * Promtale — IndexedDB Video Dosya Deposu
 * Kaydedilen .webm videolarını cihazda kalıcı olarak saklar; izleme, indirme,
 * paylaşma (gönderme) ve silme işlemlerini destekler.
 */

window.VideoStore = (() => {
  const DB_NAME = "promtale_videos_db";
  const STORE_NAME = "videos";
  const DB_VERSION = 1;

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveVideo(record) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function listVideos(ownerKey) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const all = req.result || [];
        const items = ownerKey
          ? all.filter((item) => item.ownerKey === ownerKey)
          : all;
        items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteVideo(id, ownerKey) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      if (ownerKey) {
        const getReq = store.get(id);
        getReq.onsuccess = () => {
          const rec = getReq.result;
          if (rec && rec.ownerKey === ownerKey) {
            store.delete(id);
          }
        };
      } else {
        store.delete(id);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  return {
    saveVideo,
    listVideos,
    deleteVideo
  };
})();
