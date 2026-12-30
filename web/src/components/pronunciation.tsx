"use client";

import { useRef, useState } from "react";

/** How to say the name, and a button that says it. */
export function Pronunciation({ text, audio }: { text: string; audio: string }) {
  const player = useRef<HTMLAudioElement>(null);
  const [failed, setFailed] = useState(false);

  return (
    <>
      {text}
      {audio && !failed && (
        <>
          <audio ref={player} src={audio} preload="none" onError={() => setFailed(true)} />
          <button
            type="button"
            className="needs-script link ml-2 cursor-pointer"
            onClick={() => player.current?.play().catch(() => setFailed(true))}
          >
            {text ? "Listen" : "Hear my name"}
          </button>
        </>
      )}
    </>
  );
}
