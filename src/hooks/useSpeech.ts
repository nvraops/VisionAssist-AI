import { useCallback, useEffect, useRef, useState } from 'react';
import { logDebugError } from '../lib/debugLog';

export interface SpeakOptions {
  /** Cancel any currently queued or playing utterance before speaking. */
  interrupt?: boolean;
  /** Speak even if muted (not used unless explicitly needed). */
  force?: boolean;
  /** Speech rate (default 1.05 for crisp assistive announcements). */
  rate?: number;
  /** BCP-47 language tag (e.g. 'en-US' or 'ta-IN'). */
  lang?: string;
}

export interface UseSpeechOptions {
  /** Default speech rate when SpeakOptions.rate is omitted. */
  defaultRate?: number;
  /** Default BCP-47 speech language when SpeakOptions.lang is omitted. */
  defaultLang?: string;
}

export interface UseSpeechResult {
  isSupported: boolean;
  isMuted: boolean;
  setIsMuted: (muted: boolean) => void;
  isSpeaking: boolean;
  lastSpoken: string;
  speak: (text: string, options?: SpeakOptions) => boolean;
  repeatLast: () => boolean;
  stop: () => void;
}

export function useSpeech(speechOptions: UseSpeechOptions = {}): UseSpeechResult {
  const { defaultRate = 1.05, defaultLang = 'en-US' } = speechOptions;
  const isSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [isMuted, setIsMutedState] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [lastSpoken, setLastSpoken] = useState('');

  const isMutedRef = useRef(isMuted);
  const defaultRateRef = useRef(defaultRate);
  const defaultLangRef = useRef(defaultLang);
  const lastSpokenRef = useRef('');
  const lastSpokenLangRef = useRef(defaultLang);
  // Retain active utterances so mobile browsers do not GC them mid-speech.
  const activeUtterancesRef = useRef<Set<SpeechSynthesisUtterance>>(new Set());

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    defaultRateRef.current = defaultRate;
  }, [defaultRate]);

  useEffect(() => {
    defaultLangRef.current = defaultLang;
  }, [defaultLang]);

  const stop = useCallback(() => {
    if (!isSupported) return;
    window.speechSynthesis.cancel();
    activeUtterancesRef.current.clear();
    setIsSpeaking(false);
  }, [isSupported]);

  const setIsMuted = useCallback(
    (muted: boolean) => {
      setIsMutedState(muted);
      isMutedRef.current = muted;
      if (muted) {
        stop();
      }
    },
    [stop],
  );

  const speak = useCallback(
    (text: string, options: SpeakOptions = {}): boolean => {
      const trimmed = text.trim();
      if (!trimmed || !isSupported) return false;
      if (isMutedRef.current && !options.force) return false;

      const synth = window.speechSynthesis;
      const {
        interrupt = true,
        rate = defaultRateRef.current,
        lang = defaultLangRef.current,
      } = options;

      if (interrupt) {
        synth.cancel();
        activeUtterancesRef.current.clear();
      } else if (synth.speaking || synth.pending) {
        // Avoid building a stale announcement backlog during live detection.
        return false;
      }

      const utterance = new SpeechSynthesisUtterance(trimmed);
      utterance.rate = rate;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;
      if (lang) {
        utterance.lang = lang;
      }

      activeUtterancesRef.current.add(utterance);
      lastSpokenRef.current = trimmed;
      lastSpokenLangRef.current = lang;
      setLastSpoken(trimmed);
      setIsSpeaking(true);

      const cleanup = () => {
        activeUtterancesRef.current.delete(utterance);
        if (activeUtterancesRef.current.size === 0) {
          setIsSpeaking(false);
        }
      };

      utterance.onend = cleanup;
      utterance.onerror = (event) => {
        if (event.error && event.error !== 'interrupted' && event.error !== 'canceled') {
          logDebugError('speech', `SpeechSynthesis error: ${event.error}`);
        }
        cleanup();
      };

      synth.speak(utterance);
      return true;
    },
    [isSupported],
  );

  const repeatLast = useCallback((): boolean => {
    const text = lastSpokenRef.current;
    if (!text) {
      return false;
    }
    return speak(text, {
      interrupt: true,
      force: true,
      lang: lastSpokenLangRef.current,
    });
  }, [speak]);

  useEffect(() => {
    const utterances = activeUtterancesRef.current;
    return () => {
      if (isSupported) {
        window.speechSynthesis.cancel();
      }
      utterances.clear();
    };
  }, [isSupported]);

  return {
    isSupported,
    isMuted,
    setIsMuted,
    isSpeaking,
    lastSpoken,
    speak,
    repeatLast,
    stop,
  };
}
