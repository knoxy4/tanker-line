import { useEffect, useRef } from 'react';
import { mountPixi } from './render/mountPixi';
import { Hud } from './ui/Hud';

export default function App() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const handle = mountPixi(host);
    return () => handle.dispose();
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b0f0c]">
      <div ref={hostRef} className="absolute inset-0 z-0" />
      <Hud />
    </div>
  );
}
