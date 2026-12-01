import useSpeechRecognition from './useSpeechRecognition';
import { Mic, MicOff } from 'lucide-react';

export const appendSpokenText = (current, spoken) => {
  const existing = String(current || '').trimEnd();
  return existing ? `${existing} ${spoken}` : spoken;
};

export default function VoiceInputButton({ onTranscript }) {
  const speech = useSpeechRecognition(onTranscript);
  const listening = speech.active;

  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <button type="button" onClick={speech.toggle} aria-pressed={listening}
        aria-label={listening ? 'Stop voice typing' : 'Start voice typing'}
        title={listening ? 'Stop voice typing' : 'Speak to fill this field'}
        className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border px-2 text-sm font-medium transition ${listening
          ? 'border-red-600 bg-red-600 text-white hover:bg-red-700'
          : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'}`}>
        {listening ? <MicOff size={16} /> : <Mic size={16} />}
        <span className="hidden sm:inline">{speech.status === 'retrying' ? 'Reconnecting…' : listening ? 'Listening…' : 'Speak'}</span>
      </button>
      {speech.interim && <span aria-live="polite" className="max-w-40 text-center text-[10px] leading-tight text-zinc-500">Hearing: {speech.interim}</span>}
      {speech.status === 'processing' && !speech.interim && <span role="status" className="max-w-40 text-center text-[10px] leading-tight text-zinc-500">Processing speech…</span>}
      {speech.message && <span role="status" className="max-w-40 text-center text-[10px] leading-tight text-red-500">{speech.message}</span>}
    </div>
  );
}
