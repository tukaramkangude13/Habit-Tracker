import { useCallback, useEffect, useRef, useState } from 'react';

const NETWORK_RETRY_DELAYS = [800, 1600, 3200];

const getSpeechRecognition = () => window.SpeechRecognition || window.webkitSpeechRecognition;

export default function useSpeechRecognition(onTranscript) {
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState('idle');
  const [interim, setInterim] = useState('');
  const [message, setMessage] = useState('');
  const recognitionRef = useRef(null);
  const activeRef = useRef(false);
  const callbackRef = useRef(onTranscript);
  const restartTimerRef = useRef(null);
  const restartRef = useRef(null);
  const retryCountRef = useRef(0);
  const networkErrorRef = useRef(false);
  const localLanguageReadyRef = useRef(false);
  callbackRef.current = onTranscript;

  useEffect(() => {
    const SpeechRecognition = getSpeechRecognition();
    if (!SpeechRecognition || typeof SpeechRecognition.available !== 'function') return undefined;
    const language = navigator.language || 'en-US';
    let cancelled = false;
    SpeechRecognition.available({ langs: [language], processLocally: true })
      .then((availability) => {
        if (!cancelled && availability === 'available') localLanguageReadyRef.current = true;
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const startRecognition = useCallback(() => {
    if (!activeRef.current || recognitionRef.current) return;
    const SpeechRecognition = getSpeechRecognition();
    if (!SpeechRecognition) {
      activeRef.current = false;
      setActive(false);
      setStatus('idle');
      setMessage('Voice typing is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = navigator.language || 'en-IN';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    if ('processLocally' in recognition && localLanguageReadyRef.current) {
      recognition.processLocally = true;
    }

    recognition.onstart = () => {
      if (recognitionRef.current !== recognition) return;
      setStatus('listening');
      setMessage('');
    };
    recognition.onspeechend = () => {
      if (activeRef.current) setStatus('processing');
    };
    recognition.onresult = (event) => {
      if (recognitionRef.current !== recognition) return;
      const changed = Array.from(event.results).slice(event.resultIndex);
      const completed = changed.filter((result) => result.isFinal)
        .map((result) => result[0]?.transcript?.trim())
        .filter(Boolean)
        .join(' ');
      const pending = Array.from(event.results)
        .filter((result) => !result.isFinal)
        .map((result) => result[0]?.transcript?.trim())
        .filter(Boolean)
        .join(' ');

      setInterim(pending);
      if (pending) setStatus('processing');
      if (completed) {
        retryCountRef.current = 0;
        networkErrorRef.current = false;
        setMessage('');
        setStatus('listening');
        callbackRef.current?.(completed);
      }
    };
    recognition.onerror = (event) => {
      if (recognitionRef.current !== recognition) return;
      if (event.error === 'network') {
        networkErrorRef.current = true;
        setStatus('retrying');
        setMessage('Connection is slow. Keeping recognized words and reconnecting…');
      } else if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        activeRef.current = false;
        setActive(false);
        setStatus('idle');
        setMessage('Allow microphone access in your browser to use voice typing.');
      } else if (event.error === 'audio-capture') {
        activeRef.current = false;
        setActive(false);
        setStatus('idle');
        setMessage('No microphone was found. Check your microphone and try again.');
      } else if (event.error === 'no-speech') {
        setMessage('No speech was detected. Keep Speak on and try again.');
      } else if (event.error !== 'aborted') {
        activeRef.current = false;
        setActive(false);
        setStatus('idle');
        setMessage(`Voice typing stopped (${event.error || 'unknown error'}).`);
      }
    };
    recognition.onend = () => {
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      if (!activeRef.current) {
        setStatus('idle');
        setInterim('');
        return;
      }

      if (networkErrorRef.current) {
        networkErrorRef.current = false;
        const attempt = retryCountRef.current + 1;
        retryCountRef.current = attempt;
        const delay = NETWORK_RETRY_DELAYS[attempt - 1];
        if (delay == null) {
          activeRef.current = false;
          setActive(false);
          setStatus('idle');
          setMessage('Network is still slow. Recognized words were kept; tap Speak to retry.');
          setInterim('');
          return;
        }
        setStatus('retrying');
        setMessage(`Reconnecting… retry ${attempt} of ${NETWORK_RETRY_DELAYS.length}.`);
        restartTimerRef.current = setTimeout(() => restartRef.current?.(), delay);
        setInterim('');
        return;
      }

      setStatus('listening');
      restartTimerRef.current = setTimeout(() => restartRef.current?.(), 300);
    };

    recognitionRef.current = recognition;
    setStatus('listening');
    try {
      recognition.start();
    } catch {
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      activeRef.current = false;
      setActive(false);
      setStatus('idle');
      setMessage('Could not start voice typing. Please try again.');
    }
  }, []);
  restartRef.current = startRecognition;

  const start = useCallback(() => {
    if (activeRef.current) return;
    clearTimeout(restartTimerRef.current);
    activeRef.current = true;
    retryCountRef.current = 0;
    networkErrorRef.current = false;
    setActive(true);
    setStatus('listening');
    setInterim('');
    setMessage('');
    startRecognition();
  }, [startRecognition]);

  const stop = useCallback(() => {
    activeRef.current = false;
    clearTimeout(restartTimerRef.current);
    networkErrorRef.current = false;
    setActive(false);
    const recognition = recognitionRef.current;
    if (!recognition) {
      setStatus('idle');
      setInterim('');
      return Promise.resolve();
    }

    setStatus('processing');
    return new Promise((resolve) => {
      let settled = false;
      const timeout = setTimeout(finish, 2500);
      const previousOnEnd = recognition.onend;
      function finish() {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        resolve();
      }
      recognition.onend = (event) => {
        previousOnEnd?.(event);
        finish();
      };
      try { recognition.stop(); } catch { finish(); }
    });
  }, []);

  const toggle = useCallback(() => {
    if (activeRef.current) stop();
    else start();
  }, [start, stop]);

  useEffect(() => () => {
    activeRef.current = false;
    clearTimeout(restartTimerRef.current);
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (!recognition) return;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    try { recognition.stop(); } catch { /* recognition may already be stopped */ }
  }, []);

  return { active, status, interim, message, start, stop, toggle };
}
