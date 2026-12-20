import { useCallback, useEffect, useRef, useState } from 'react';

/** The parts of the browser speech recognition API this page uses. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}

function recognitionClass(): (new () => Recognition) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Speak instead of type, where the browser can turn speech into text.
 * One press listens for one sentence: `onHeard` gets the words as they form,
 * `onDone` gets the finished sentence.
 */
export function useListening(onHeard: (text: string) => void, onDone: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const session = useRef<Recognition | null>(null);
  const handlers = useRef({ onHeard, onDone });
  handlers.current = { onHeard, onDone };
  const supported = recognitionClass() !== null;

  const stop = useCallback(() => {
    session.current?.abort();
    session.current = null;
    setListening(false);
  }, []);

  const listen = useCallback(() => {
    const Class = recognitionClass();
    if (!Class) return;
    session.current?.abort();
    const recognition = new Class();
    session.current = recognition;
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;
    let said = '';
    let finished = false;
    recognition.onresult = (event) => {
      if (session.current !== recognition) return;
      said = Array.from(event.results, (result) => result[0]?.transcript ?? '').join(' ').trim();
      finished = Array.from(event.results).every((result) => result.isFinal);
      handlers.current.onHeard(said);
    };
    recognition.onerror = (event) => {
      if (session.current !== recognition) return;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') setProblem('The microphone is blocked for this page. Allow it in the address bar, or type instead.');
      else if (event.error === 'audio-capture') setProblem('No microphone was found. Type instead.');
      else if (event.error === 'network') setProblem('Speech recognition could not be reached. Type instead.');
    };
    recognition.onend = () => {
      if (session.current !== recognition) return;
      session.current = null;
      setListening(false);
      if (finished && said) handlers.current.onDone(said);
    };
    setProblem(null);
    try {
      recognition.start();
      setListening(true);
    } catch {
      session.current = null;
      setProblem('The microphone could not be started. Type instead.');
    }
  }, []);

  useEffect(() => stop, [stop]);

  return { supported, listening, problem, listen, stop };
}
