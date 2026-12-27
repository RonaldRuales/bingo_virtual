/**
 * Servicio de canto por voz con prioridad de acento ecuatoriano (es-EC: Andrea / Luis en Edge),
 * diccionario jocoso personalizable, soporte opcional de MP3 propios (edge-tts) y efectos Web Audio.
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

function voicePriorityScore(v) {
  const lang = String(v.lang || '').toLowerCase();
  const name = String(v.name || '').toLowerCase();
  if (lang.startsWith('es-ec') || lang.startsWith('es_ec')) {
    if (name.includes('andrea') || name.includes('luis') || name.includes('natural') || name.includes('online')) return 120;
    return 110;
  }
  if (lang.startsWith('es-co') || lang.startsWith('es-pe')) return 85;
  if (lang.startsWith('es-mx') || lang.startsWith('es-419') || lang.startsWith('es-us')) return 75;
  if (lang.startsWith('es-es') || lang.startsWith('es_es')) return 20;
  if (lang.startsWith('es')) return 50;
  return 0;
}

export function onVoicesUpdated(handler) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return () => {};
  const listener = () => handler(getAvailableSpanishVoices());
  window.speechSynthesis.addEventListener('voiceschanged', listener);
  return () => window.speechSynthesis.removeEventListener('voiceschanged', listener);
}

export function getAvailableSpanishVoices() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const all = window.speechSynthesis.getVoices() || [];
  return all
    .filter((v) => /^es/i.test(String(v.lang || '')))
    .sort((a, b) => voicePriorityScore(b) - voicePriorityScore(a));
}

export function pickBestEcuadorVoice(preferredVoiceURI = '') {
  const spanish = getAvailableSpanishVoices();
  if (spanish.length === 0) return null;
  if (preferredVoiceURI) {
    const exact = spanish.find((v) => v.voiceURI === preferredVoiceURI || v.name === preferredVoiceURI);
    if (exact) return exact;
  }
  return spanish[0];
}

export function speakAnnouncement(text, options = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const opts = typeof options === 'number' ? { rate: options } : (options || {});
  try {
    if (activeMp3Audio) {
      activeMp3Audio.pause();
      activeMp3Audio = null;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(String(text || ''));
    utter.lang = 'es-EC';
    utter.rate = Math.min(1.5, Math.max(0.6, Number(opts.rate) || 1.05));
    utter.pitch = Math.min(1.5, Math.max(0.7, Number(opts.pitch) || 1.1));
    const chosen = pickBestEcuadorVoice(opts.voiceURI || '');
    if (chosen) {
      utter.voice = chosen;
      utter.lang = chosen.lang || 'es-EC';
    }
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

  // Opción híbrida: usar MP3 neuronal es-EC pregrabado (salvo si el usuario editó o pausó esa frase)
  if (opts.preferMp3 && opts.jocosoEnabled !== false && !entry?.isCustom && entry?.enabled !== false && typeof Audio !== 'undefined') {
    try {
      const padded = String(Number(num)).padStart(2, '0');
      const mp3Url = `./assets/audio/balls/${padded}.mp3`;
      if (activeMp3Audio) {
        activeMp3Audio.pause();
        activeMp3Audio = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      const audio = new Audio(mp3Url);
      activeMp3Audio = audio;
      audio.addEventListener('error', () => {
        activeMp3Audio = null;
        speakAnnouncement(text, opts);
      }, { once: true });
      audio.play().catch(() => {
        activeMp3Audio = null;
        speakAnnouncement(text, opts);
      });
      return true;
    } catch {
      // Continuar con Web Speech es-EC
    }
  }

  return speakAnnouncement(text, opts);
}
