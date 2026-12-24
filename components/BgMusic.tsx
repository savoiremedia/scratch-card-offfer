"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Loops public/chrismas-audio.mp3 in the background.
 * Mobile browsers block autoplay with sound, so playback starts on the
 * first user gesture (tap/keydown). Includes a mute toggle.
 */
export default function BgMusic() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const startedRef = useRef(false);
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const start = () => {
      if (startedRef.current) return;
      const a = audioRef.current;
      if (!a) return;
      a.volume = 0.35;
      a.play()
        .then(() => {
          startedRef.current = true;
          setPlaying(true);
        })
        .catch(() => {
          // autoplay still blocked — the next gesture will try again
        });
    };

    window.addEventListener("pointerdown", start);
    window.addEventListener("touchstart", start);
    window.addEventListener("keydown", start);
    return () => {
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("touchstart", start);
      window.removeEventListener("keydown", start);
    };
  }, []);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    const next = !a.muted;
    a.muted = next;
    setMuted(next);
    if (!next && a.paused) {
      a.play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
    }
  };

  return (
    <>
      <audio ref={audioRef} src="/chrismas-audio.mp3" loop preload="auto" />
      <button
        type="button"
        onClick={toggle}
        aria-label={muted || !playing ? "Unmute music" : "Mute music"}
        className="fixed left-4 top-4 z-30 rounded-full border border-white/40 bg-black/35 px-3 py-2 text-sm text-white shadow-lg backdrop-blur-md transition hover:bg-black/50 active:scale-95"
      >
        {muted || !playing ? "🔇" : "🎵"}
      </button>
    </>
  );
}
