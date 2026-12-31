import { useState } from 'react';

let film: Promise<string> | undefined;

async function load() {
  const reply = await fetch('/drainboard.mp4');
  if (!reply.ok) throw new Error(`The film answered ${reply.status}`);
  return URL.createObjectURL(await reply.blob());
}

async function play(video: HTMLVideoElement) {
  try {
    film ??= load();
    video.src ||= await film;
    await video.play();
  } catch {
    film = undefined;
  }
}

function playUnlessStill(video: HTMLVideoElement | null) {
  if (video && !matchMedia('(prefers-reduced-motion: reduce)').matches) void play(video);
}

export function Film() {
  const [playing, setPlaying] = useState(false);
  return (
    <figure className="relative overflow-hidden rounded-xl border border-white/10 bg-[#0b0c0e] shadow-2xl">
      <video
        ref={playUnlessStill}
        poster="/drainboard.jpg"
        width={1632}
        height={1020}
        className="block h-auto w-full"
        aria-label="Drainboard in use: charts draw in, a pointer reads throughput, follows jobs from each queue to where they ended, finds the hours when jobs fail, and switches to 24 hours"
        loop
        muted
        playsInline
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button
        type="button"
        className="absolute right-3 bottom-3 rounded-lg bg-black/70 px-3 py-1.5 text-sm font-medium text-white backdrop-blur focus-visible:outline-2 focus-visible:outline-white"
        onClick={({ currentTarget }) => {
          const video = currentTarget.parentElement?.querySelector('video');
          if (!video) return;
          if (playing) video.pause();
          else void play(video);
        }}
      >
        {playing ? 'Pause' : 'Play'}
      </button>
    </figure>
  );
}
