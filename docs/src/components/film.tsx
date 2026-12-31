import { useState } from 'react';

function playUnlessStill(video: HTMLVideoElement | null) {
  if (video && !matchMedia('(prefers-reduced-motion: reduce)').matches) void video.play();
}

export function Film() {
  const [playing, setPlaying] = useState(false);
  return (
    <figure className="relative overflow-hidden rounded-xl border border-white/10 bg-[#0b0c0e] shadow-2xl">
      <video
        ref={playUnlessStill}
        src="/drainboard.mp4"
        poster="/drainboard.jpg"
        width={1632}
        height={1020}
        className="block h-auto w-full"
        aria-label="Drainboard in use: charts draw in, a pointer reads throughput, follows jobs from each queue to where they ended, finds the hours when jobs fail, and switches to 24 hours"
        loop
        muted
        playsInline
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button
        type="button"
        className="absolute right-3 bottom-3 rounded-lg bg-black/70 px-3 py-1.5 text-sm font-medium text-white backdrop-blur focus-visible:outline-2 focus-visible:outline-white"
        onClick={({ currentTarget }) => {
          const video = currentTarget.parentElement?.querySelector('video');
          if (playing) video?.pause();
          else void video?.play();
        }}
      >
        {playing ? 'Pause' : 'Play'}
      </button>
    </figure>
  );
}
