/**
 * Servicio seguro de carga y optimización de logos institucionales (Marca Blanca).
 * - Solo admite PNG, JPG y WebP (evita SVG subidos por usuarios para prevenir XSS).
 * - Redimensiona automáticamente en canvas a un máximo de 320×320 px para proteger
 *   la cuota de localStorage y mantener los perfiles JSON ligeros.
 */
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_INPUT_BYTES = 5 * 1024 * 1024; // 5 MB

export function isSafeImageUrl(url) {
  const s = String(url || '').trim();
  if (!s) return false;
  if (s.startsWith('./') || s.startsWith('../')) return true;
  if (/^https:\/\//i.test(s)) return true;
  if (/^data:image\/(png|jpeg|webp);base64,/i.test(s)) return true;
  return false;
}

export function processLogoFile(file, maxDimension = 320) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No se seleccionó ningún archivo.'));
      return;
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      reject(new Error('Formato no permitido. Usa PNG, JPG o WebP.'));
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      reject(new Error('La imagen supera el máximo permitido de 5 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        // Conservar transparencia para PNG; usar WebP si el navegador lo soporta
        const outputMime = file.type === 'image/png' ? 'image/png' : 'image/webp';
        let dataUrl = canvas.toDataURL(outputMime, 0.88);
        if (dataUrl.length > 260000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
        resolve({
          dataUrl,
          width,
          height,
          approxKb: Math.round((dataUrl.length * 0.75) / 1024),
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function exportBrandProfileJson(state) {
  const profile = {
    schema: 'bingo-virtual-pro-brand-v1',
    exportedAt: new Date().toISOString(),
    brand: state.config.brand,
    themeId: state.config.themeId,
    cardPrefix: state.config.game.cardPrefix,
    cardPrice: state.config.game.cardPrice,
    bundlePromo: state.config.game.bundlePromo,
    winnerPolicy: state.config.game.winnerPolicy,
    roundSequence: state.config.game.roundSequence,
    roomCode: state.config.cloud.roomCode,
  };
  const slug = String(state.config.brand.name || 'institucion')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'perfil';
  const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `perfil-bingo-${slug}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
