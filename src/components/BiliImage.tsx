import { useEffect, useState } from 'react';

const thumbnailSuffix = { avatar: '@160w_160h_1c.webp', cover: '@640w_360h_1c.webp', poster: '@1280w.webp' };

function imageSources(src: string, kind: keyof typeof thumbnailSuffix) {
  const match = src.match(/^https?:\/\/i[012]\.hdslb\.com(\/bfs\/[^?#]+)$/i);
  if (!match) return [src];
  const mirrors = ['i0', 'i2', 'i1'].map(host => `https://${host}.hdslb.com${match[1]}`);
  const ordered = src.startsWith('https://i2.') ? [mirrors[1], mirrors[0], mirrors[2]] : mirrors;
  if (!/\.(?:jpe?g|png|webp)$/i.test(match[1]) || match[1].includes('@')) return ordered;
  const thumbnail = thumbnailSuffix[kind];
  return [...ordered.map(url => url + thumbnail), ordered[0]];
}

export function BiliImage({ src, kind }: { src: string; kind: keyof typeof thumbnailSuffix }) {
  return <ImageAttempt key={src} sources={imageSources(src, kind)} />;
}

function ImageAttempt({ sources }: { sources: string[] }) {
  const [attempts, setAttempts] = useState(1);
  const [winner, setWinner] = useState<string | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  useEffect(() => {
    if (winner || attempts >= sources.length) return;
    const timer = window.setTimeout(() => setAttempts(attempts + 1), 1800);
    return () => window.clearTimeout(timer);
  }, [attempts, sources.length, winner]);

  return <>{sources.slice(0, attempts).map((url, index) => {
    if (failed.includes(url) || (winner && winner !== url)) return null;
    return <img key={url} src={url} alt="" referrerPolicy="no-referrer"
      style={winner === url || index === 0 ? undefined : { display: 'none' }}
      onLoad={() => setWinner(current => current ?? url)}
      onError={() => {
        setFailed(current => [...current, url]);
        setAttempts(current => Math.max(current, Math.min(index + 2, sources.length)));
      }} />;
  })}</>;
}
