/**
 * Servicio de canto EXCLUSIVAMENTE con acento ecuatoriano (es-EC).
 * - Usa los 90 audios MP3 neuronales reales de Ecuador (es-EC-LuisNeural) en ./assets/audio/balls/01.mp3..90.mp3.
 * - Elimina por completo cualquier voz con acento de España (es-ES) u otros países:
 *   getAvailableSpanishVoices() y pickBestEcuadorVoice() devuelven ÚNICAMENTE voces es-EC.
 * - Jamás hace respaldo silencioso a voces es-ES.
 */
import { getBallLetter75 } from '../config/app.config.js';
import { getActiveCallPhrase } from '../data/ecuador-calls.js';

let audioCtx = null;
let activeMp3Audio = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playTone(freq = 587.33, durationMs = 140, type = 'sine', gainValue = 0.08) {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
  } catch {
    // Ignorar si el navegador bloquea autoplay
  }
}

export function playDrawSound() {
  playTone(523.25, 90, 'triangle', 0.07);
  setTimeout(() => playTone(783.99, 140, 'sine', 0.08), 80);
}

export function playBingoFanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => {
    setTimeout(() => playTone(n, 220, 'triangle', 0.1), idx * 120);
  });
}

function isEcuadorVoice(v) {
  return /^es[-_]ec/i.test(String(v?.lang || ''));
}

function voicePriorityScore(v) {
  if (!isEcuadorVoice(v)) return 0;
  const name = String(v?.name || '').toLowerCase();
  if (name.includes('luis') || name.includes('andrea') || name.includes('natural') || name.includes('online')) return 120;
  return 100;
}

/**
 * Devuelve EXCLUSIVAMENTE voces de Ecuador (es-EC). Cero voces de España (es-ES).
 */
export function getAvailableEcuadorVoices() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const all = window.speechSynthesis.getVoices() || [];
  return all
    .filter(isEcuadorVoice)
    .sort((a, b) => voicePriorityScore(b) - voicePriorityScore(a));
}

// Alias retrocompatible (ya no incluye voces de España ni otros países)
export function getAvailableSpanishVoices() {
  return getAvailableEcuadorVoices();
}

export function onVoicesUpdated(handler) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return () => {};
  const listener = () => handler(getAvailableEcuadorVoices());
  window.speechSynthesis.addEventListener('voiceschanged', listener);
  return () => window.speechSynthesis.removeEventListener('voiceschanged', listener);
}

export function pickBestEcuadorVoice(preferredVoiceURI = '') {
  const ecVoices = getAvailableEcuadorVoices();
  if (ecVoices.length === 0) return null;
  if (preferredVoiceURI) {
    const exact = ecVoices.find((v) => v.voiceURI === preferredVoiceURI || v.name === preferredVoiceURI);
    if (exact) return exact;
  }
  return ecVoices[0];
}

/**
 * Solo habla por Web Speech si existe una voz real de Ecuador (es-EC).
 * Si no existe (p. ej. Chrome sin paquete es-EC), NO reproduce acento español (es-ES).
 */
export function speakAnnouncement(text, options = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const opts = typeof options === 'number' ? { rate: options } : (options || {});
  const chosen = pickBestEcuadorVoice(opts.voiceURI || '');
  if (!chosen) {
    opts.onNoEcuadorVoice?.();
    return false;
  }
  try {
    if (activeMp3Audio) {
      activeMp3Audio.pause();
      activeMp3Audio = null;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(String(text || ''));
    utter.voice = chosen;
    utter.lang = chosen.lang || 'es-EC';
    utter.rate = Math.min(1.5, Math.max(0.6, Number(opts.rate) || 1.05));
    utter.pitch = Math.min(1.5, Math.max(0.7, Number(opts.pitch) || 1.1));
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

export function buildBallSpokenText(num, variant = '75', jocosoEnabled = true, dictionary = null) {
  const baseCall = String(variant) === '90'
    ? `Número ${num}`
    : `${getBallLetter75(num)}, ${num}`;
  if (!jocosoEnabled) return baseCall;
  const phrase = getActiveCallPhrase(num, dictionary);
  if (!phrase) return baseCall;
  return `${baseCall}... ${phrase}`;
}

export function speakBall(num, variant = '75', options = {}) {
  const opts = typeof options === 'number' ? { rate: options } : (options || {});
  const entry = Array.isArray(opts.dictionary)
    ? opts.dictionary.find((c) => Number(c.number) === Number(num))
    : null;
  const text = buildBallSpokenText(num, variant, opts.jocosoEnabled !== false, opts.dictionary);

  // Siempre reproducir primero el MP3 real de Ecuador (es-EC Luis Neural) para frases oficiales
  // Jamás hacer respaldo a voces con acento de España (es-ES)
  const shouldPlayMp3 =
    typeof Audio !== 'undefined' &&
    !entry?.isCustom &&
    entry?.enabled !== false;

  if (shouldPlayMp3 && opts.preferMp3 !== false) {
    try {
      const padded = String(Number(num)).padStart(2, '0');
      const voiceId = String(opts.ecuadorVoiceId || 'luis').toLowerCase() === 'andrea' ? 'andrea' : 'luis';
      const relPath = voiceId === 'andrea'
        ? `./assets/audio/balls/andrea/${padded}.mp3`
        : `./assets/audio/balls/${padded}.mp3`;
      const mp3Url = typeof window !== 'undefined'
        ? new URL(relPath, window.location.href).href
        : relPath;
      if (activeMp3Audio) {
        activeMp3Audio.pause();
        activeMp3Audio = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      const audio = new Audio(mp3Url);
      audio.preload = 'auto';
      activeMp3Audio = audio;
      const onFail = (reason) => {
        console.warn('[Voz es-EC MP3] No se pudo reproducir:', mp3Url, reason);
        activeMp3Audio = null;
        // Solo respaldar si existe voz es-EC real; nunca es-ES
        const spokeEc = speakAnnouncement(text, opts);
        if (!spokeEc) opts.onFallback?.(reason);
      };
      audio.addEventListener('error', () => onFail('error_carga'), { once: true });
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => onFail(err?.name || 'autoplay_bloqueado'));
      }
      return true;
    } catch (err) {
      console.warn('[Voz es-EC MP3] Excepción:', err);
    }
  }

  // Frases personalizadas editadas: solo hablan si hay voz es-EC real (nunca es-ES)
  const spoke = speakAnnouncement(text, opts);
  if (!spoke) {
    opts.onFallback?.('sin_voz_ec_navegador');
  }
  return spoke;
}
