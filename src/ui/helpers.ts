export function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeUrl(url: string | undefined): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) && !trimmed.includes('grounding-api-redirect')) {
    return trimmed;
  }
  return '';
}

export function formatMoney(amount: number): string {
  return `$${Number(amount || 0).toFixed(2)}`;
}

export function formatTimerMMSS(totalSec: number): string {
  const clamped = Math.max(0, Math.round(totalSec));
  const mm = Math.floor(clamped / 60);
  const ss = clamped % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

let sharedAudioCtx: AudioContext | null = null;

export function unlockKitchenAudio(): void {
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
  } catch {
    // Ignore audio context errors on headless/restricted browsers
  }
}

export function playKitchenThreeChime(): void {
  try {
    unlockKitchenAudio();
    if (!sharedAudioCtx) return;
    const ctx = sharedAudioCtx;
    const now = ctx.currentTime;
    const notes = [659.25, 783.99, 1046.5]; // Warm E5 -> G5 -> C6 chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.36);
    });
  } catch {
    // Ignore
  }
}

/**
 * Downscales and compresses an uploaded image File to JPEG <= 1100px wide
 * so multimodal Gemini Free Tier calls and offline HTML exports stay fast and compact.
 */
export async function readImageFileCompressed(
  file: File,
  maxWidth = 1100,
): Promise<{ base64: string; mimeType: string; dataUri: string }> {
  const dataUriRaw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    const [, b64 = ''] = dataUriRaw.split(',');
    return {
      base64: b64,
      mimeType: file.type || 'image/jpeg',
      dataUri: dataUriRaw,
    };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('No 2d context');
        ctx.fillStyle = '#FAF6F0';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const compressedUri = canvas.toDataURL('image/jpeg', 0.82);
        const [, b64 = ''] = compressedUri.split(',');
        resolve({
          base64: b64,
          mimeType: 'image/jpeg',
          dataUri: compressedUri,
        });
      } catch {
        const [, b64 = ''] = dataUriRaw.split(',');
        resolve({
          base64: b64,
          mimeType: file.type || 'image/jpeg',
          dataUri: dataUriRaw,
        });
      }
    };
    img.onerror = () => {
      const [, b64 = ''] = dataUriRaw.split(',');
      resolve({
        base64: b64,
        mimeType: file.type || 'image/jpeg',
        dataUri: dataUriRaw,
      });
    };
    img.src = dataUriRaw;
  });
}
