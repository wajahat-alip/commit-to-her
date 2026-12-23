import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';

export default function MusicToggle({ isPlaying, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={isPlaying}
      aria-label={isPlaying ? 'Turn music off' : 'Turn music on'}
      className="quiet-glass fixed right-6 top-6 z-50 inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium tracking-wide text-ivory-warm/85 hover:text-ivory-warm"
    >
      {isPlaying ? (
        <Volume2 className="h-4 w-4 text-gold-champagne" strokeWidth={1.5} aria-hidden="true" />
      ) : (
        <VolumeX className="h-4 w-4 text-ivory-warm/55" strokeWidth={1.5} aria-hidden="true" />
      )}
      <span className="font-sans">Music: {isPlaying ? 'On' : 'Off'}</span>
    </button>
  );
}
