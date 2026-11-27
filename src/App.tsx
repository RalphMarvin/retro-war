import {useEffect, useState} from 'react';
import {GameScreen} from './ui/GameScreen';

function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    mq.addEventListener('change', onChange);
    onChange();
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

function Message({title, body}: {title: string; body: string}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-slate-950 p-8 text-center text-white">
      <h1 className="text-2xl font-bold tracking-wide">{title}</h1>
      <p className="max-w-sm text-slate-300">{body}</p>
    </div>
  );
}

export default function App() {
  const isTouch = useMedia('(pointer: coarse)');
  const isPortrait = useMedia('(orientation: portrait)');

  if (!isTouch) {
    return <Message title="RETRO WAR" body="This game is mobile only. Open this page on your phone." />;
  }

  return (
    <div className="relative h-full w-full">
      <GameScreen suspended={isPortrait} />
      {isPortrait && (
        <div className="absolute inset-0 z-50">
          <Message title="Rotate your phone" body="Retro War is played in landscape." />
        </div>
      )}
    </div>
  );
}
