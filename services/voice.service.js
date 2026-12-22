/**
 * Servicio de canto por voz en español (Web Speech API)
 * y efectos de sonido ligeros sintetizados con Web Audio API (sin descargar MP3).
 */
import { getBallLetter75 } from '../config/app.config.js';

let audioCtx = null;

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

export function speakBall(num, variant = '75', rate = 0.95) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const phrase =
      String(variant) === '90'
        ? `Número ${num}`
        : `${getBallLetter75(num)}, ${num}`;
    const utter = new SpeechSynthesisUtterance(phrase);
    utter.lang = 'es-EC';
    utter.rate = Math.min(1.5, Math.max(0.6, Number(rate) || 0.95));

    const voices = window.speechSynthesis.getVoices();
    const esVoice = voices.find((v) => /^es[-_](EC|MX|CO|ES|US)/i.test(v.lang)) || voices.find((v) => /^es/i.test(v.lang));
    if (esVoice) utter.voice = esVoice;

    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

export function speakAnnouncement(text, rate = 0.98) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(String(text));
    utter.lang = 'es-EC';
    utter.rate = Math.min(1.4, Math.max(0.7, Number(rate) || 0.98));
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}
