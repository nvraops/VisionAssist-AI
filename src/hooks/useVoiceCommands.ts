import { useCallback, useEffect, useRef, useState } from 'react';
import { logDebugError, logDebugEvent } from '../lib/debugLog';
import { parseVoiceCommand, type VoiceCommand } from '../lib/voiceCommands';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export interface UseVoiceCommandsOptions {
  onBeforeListen?: () => void;
  onCommand: (command: VoiceCommand, transcript: string) => void;
  onUnrecognized?: (transcript: string) => void;
}

export interface UseVoiceCommandsResult {
  isSupported: boolean;
  isListening: boolean;
  toggleListening: () => void;
  stopListening: () => void;
}

export function useVoiceCommands({
  onBeforeListen,
  onCommand,
  onUnrecognized,
}: UseVoiceCommandsOptions): UseVoiceCommandsResult {
  const isSupported = getSpeechRecognitionConstructor() !== null;
  const [isListening, setIsListening] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const onBeforeListenRef = useRef(onBeforeListen);
  const onCommandRef = useRef(onCommand);
  const onUnrecognizedRef = useRef(onUnrecognized);

  useEffect(() => {
    onBeforeListenRef.current = onBeforeListen;
  }, [onBeforeListen]);

  useEffect(() => {
    onCommandRef.current = onCommand;
  }, [onCommand]);

  useEffect(() => {
    onUnrecognizedRef.current = onUnrecognized;
  }, [onUnrecognized]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore abort errors on already-ended instances.
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  const toggleListening = useCallback(() => {
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      return;
    }

    if (recognitionRef.current) {
      stopListening();
      logDebugEvent('voice', 'Listening cancelled');
      return;
    }

    onBeforeListenRef.current?.();

    try {
      const recognition = new Ctor();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 3;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        const result = event.results[0];
        if (!result) {
          return;
        }

        const alternatives: string[] = [];
        for (let i = 0; i < result.length; i += 1) {
          const text = result[i]?.transcript?.trim();
          if (text) {
            alternatives.push(text);
          }
        }

        const primaryTranscript = alternatives[0] ?? '';
        logDebugEvent('voice', `Heard: "${primaryTranscript}"`);

        let matchedCommand: VoiceCommand | null = null;
        let matchedPhrase = primaryTranscript;
        for (const phrase of alternatives) {
          const parsed = parseVoiceCommand(phrase);
          if (parsed) {
            matchedCommand = parsed;
            matchedPhrase = phrase;
            break;
          }
        }

        if (matchedCommand) {
          logDebugEvent(
            'voice',
            `Command matched: ${matchedCommand} ("${matchedPhrase}")`,
          );
          onCommandRef.current(matchedCommand, matchedPhrase);
        } else if (primaryTranscript) {
          logDebugEvent('voice', `No command matched for "${primaryTranscript}"`);
          onUnrecognizedRef.current?.(primaryTranscript);
        }
      };

      recognition.onerror = (event) => {
        if (event.error !== 'aborted') {
          logDebugError('voice', `SpeechRecognition error: ${event.error}`);
        }
        recognitionRef.current = null;
        setIsListening(false);
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      logDebugEvent('voice', 'Push-to-talk listening started');
      recognition.start();
    } catch (err) {
      recognitionRef.current = null;
      setIsListening(false);
      logDebugError('voice', err);
    }
  }, [stopListening]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore unmount abort errors.
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  return {
    isSupported,
    isListening,
    toggleListening,
    stopListening,
  };
}
