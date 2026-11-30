import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAccount } from '../account/AccountProvider';
import { biliRequest } from '../account/api';
import { useApp } from '../../state/store';
import { PLAYBACK_RATES, usePlayerPreferences, type PlayerPreferences } from './preferences';
import { useVideoExtras } from './useVideoExtras';
import { readPlayback, usePlaybackMemory, type SavedPlayback } from './playbackMemory';
export type Placement = 'chat' | 'dock';
export type VideoPart = { cid: number; page: number; title: string; duration: number };
export type VideoInfo = { bvid: string; cid: number; title: string; cover: string; author: string; authorId: string; duration: number; parts: VideoPart[]; part: number; partTitle: string; canPrevious: boolean; canNext: boolean };
type Quality = { id: string; quality: number; label: string; codec: string; width: number; height: number };
type Playback = { manifest: string; qualities: Quality[]; initialQuality: string; duration: number };
type VideoContextValue = ReturnType<typeof useVideoExtras> & {
  preferences: PlayerPreferences; updatePreferences: (patch: Partial<PlayerPreferences>) => void;
  next: () => Promise<void>; previous: () => Promise<void>; retryPlayback: () => void; toggleMute: () => void; setRate: (rate: number) => void; getMediaElement: () => HTMLVideoElement;
  video: VideoInfo | null; loading: boolean; preparing: boolean; error: string; hasFrame: boolean; playing: boolean; time: number; duration: number; volume: number; pendingPart: number | null;
  qualities: Quality[]; quality: string; placement: Placement; ownerThread: string | null;
  refresh: () => Promise<void>; toggle: () => Promise<void>; seek: (time: number) => void; setVolume: (value: number) => void;
  playSearchVideo: (bvid: string, resume?: { cid?: number; time?: number }) => Promise<void>;
  selectPart: (cid: number) => Promise<void>;
  setQuality: (id: string) => void; move: (to: Placement) => void; register: (place: Placement, host: HTMLElement | null) => void;
};
const Context = createContext<VideoContextValue>(null!);
export const useVideo = () => useContext(Context);
export function VideoProvider({ children }: { children: ReactNode }) {
  const account = useAccount(), { state, dispatch } = useApp();
  const { preferences, updatePreferences } = usePlayerPreferences();
  const preferenceRef = useRef(preferences); preferenceRef.current = preferences;
  const lastAudible = useRef(preferences.volume || .8);
  const selectionRequest = useRef<{ operation: string; bvid?: string; cid?: number; resume?: { cid?: number; time?: number }; restore?: SavedPlayback }>({ operation: 'firstVideo' });
  const resumeTime = useRef(0);
  const selectionFailed = useRef(false);
  const [video,setVideo] = useState<VideoInfo | null>(null), [loading,setLoading] = useState(false), [preparing,setPreparing] = useState(false), [error,setError] = useState('');
  const [hasFrame, setHasFrame] = useState(false);
  const [playing,setPlaying] = useState(false), [time,setTime] = useState(0), [duration,setDuration] = useState(0), [volume,updateVolume] = useState(preferences.volume);
  const [qualities,setQualities] = useState<Quality[]>([]), [quality,updateQuality] = useState(''), [placement,setPlacement] = useState<Placement>('chat');
  const [ownerThread,setOwnerThread] = useState<string | null>(null);
  const [pendingPart,setPendingPart] = useState<number | null>(null);
  const element = useRef<HTMLVideoElement | null>(null), engine = useRef<any>(null), hosts = useRef<Partial<Record<Placement,HTMLElement>>>({});
  const preferred = useRef<Placement>('chat'), requestId = useRef(0), preparingRef = useRef(false), selected = useRef<VideoInfo | null>(null);
  const lastUser = useRef<string | null>(null), playbackReady = useRef(false);
  const eligible = useRef(account.eligible); eligible.current = account.eligible;
  const playIntent = useRef(false), movingPlayback = useRef(false);
  const stateRef = useRef(state); stateRef.current = state;
  if (!element.current) {
    element.current = document.createElement('video'); element.current.playsInline = true; element.current.preload = 'none';
    element.current.setAttribute('aria-label','B站视频'); element.current.className = 'bili-video-element';
    element.current.volume = preferences.volume; element.current.playbackRate = preferences.rate;
  }
  const reset = useCallback(() => {
    requestId.current++; preparingRef.current = false; playbackReady.current = false; playIntent.current = false; movingPlayback.current = false;
    const el = element.current!;
    el.dispatchEvent(new Event('bilibili-before-reset'));
    resumeTime.current = 0;
    el.pause(); engine.current?.reset(); engine.current = null;
    el.removeAttribute('src'); el.load(); setHasFrame(false);
    setPreparing(false); setPlaying(false); setTime(0); setQualities([]); updateQuality(''); setPendingPart(null);
  },[]);
  const attach = useCallback(() => {
    const el = element.current!, host = hosts.current[preferred.current];
    if (host && el.parentElement !== host) {
      host.prepend(el);
      if (movingPlayback.current && eligible.current) void el.play().catch(() => setError('请点击播放继续观看'));
      movingPlayback.current = false;
    }
    if (!host) { playIntent.current = false; movingPlayback.current = false; el.pause(); el.remove(); }
  },[]);
  const register = useCallback((place: Placement, host: HTMLElement | null) => {
    if (host) hosts.current[place] = host; else delete hosts.current[place];
    queueMicrotask(attach);
  },[attach]);
  const loadSelection = useCallback(async (operation: string, autoplay: boolean, restore?: SavedPlayback) => {
    if (!eligible.current) return;
    selectionRequest.current = { operation, restore };
    selectionFailed.current = false;
    const previous = operation === 'nextVideo' || operation === 'previousVideo' ? selected.current : null;
    reset(); const id = requestId.current;
    setLoading(true); setError(''); setVideo(null); selected.current = null; setDuration(0);
    const current = stateRef.current;
    const targetThread = current.threads.find(t => t.id === restore?.thread)?.id
      || current.threads.find(t => t.id === current.activeThread)?.id
      || current.threads.find(t => t.id === 'desktop-demo-layout')?.id || current.threads[0]?.id || null;
    setOwnerThread(previous => restore || operation === 'firstVideo' || !previous ? targetThread : previous);
    if (targetThread && (restore || !current.activeThread)) dispatch({ type: 'SELECT_THREAD', id: targetThread });
    try {
      const info = await biliRequest<VideoInfo>(operation, restore ? { bvid: restore.bvid, cid: restore.cid } : undefined);
      if (requestId.current !== id || !eligible.current) return;
      selected.current = info; setVideo(info); setDuration(info.duration);
      if (restore) {
        resumeTime.current = Math.min(restore.time, Math.max(0, info.duration - 1)); setTime(resumeTime.current);
      }
      setLoading(false);
      if (autoplay) {
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        if (requestId.current !== id || !eligible.current) return;
        attach(); void toggle();
      }
    } catch (e) {
      if (requestId.current === id) {
        selectionFailed.current = true;
        if (previous) { selected.current = previous; setVideo(previous); setDuration(previous.duration); }
        setError((e as Error).message);
      }
    }
    finally { if (requestId.current === id) setLoading(false); }
  },[reset,attach]);
  const refresh = useCallback(() => loadSelection('firstVideo', false), [loadSelection]);
  useEffect(() => {
    const current = stateRef.current;
    dispatch({ type: 'SET', value: { page: current.threads.some(t => t.id === current.activeThread) ? 'thread' : 'home', panelOpen: false } });
    dispatch({ type: 'SETTINGS', value: { homePanelOpen: false } });
  }, [dispatch]);
  useEffect(() => {
    const uid = account.profile?.uid || null;
    if (!account.checking && !uid) {
      lastUser.current = null; reset(); selected.current = null; setVideo(null); setDuration(0); setLoading(false); setError(''); setOwnerThread(null);
    } else if (!account.eligible) { playIntent.current = false; element.current!.pause(); }
    else if (uid !== lastUser.current) {
      lastUser.current = uid;
      const saved = uid ? readPlayback(uid) : null;
      if (saved) void loadSelection('selectVideo', false, saved);
      else void refresh();
    }
  },[account.eligible,account.profile?.uid,account.checking,refresh,reset,loadSelection]);
  usePlaybackMemory(video, lastUser.current || '', ownerThread, element.current!, resumeTime);
  useEffect(() => {
    const el = element.current!;
    const frame = () => setHasFrame(el.readyState >= el.HAVE_CURRENT_DATA);
    el.addEventListener('loadeddata', frame); el.addEventListener('emptied', frame);
    const tick = () => { setTime(el.currentTime || 0); if (Number.isFinite(el.duration)) setDuration(el.duration); };
    const play = () => setPlaying(true), pause = () => setPlaying(false);
    const fail = () => { if (selected.current && el.error) { playbackReady.current = false; setPreparing(false); preparingRef.current = false; setError('视频加载失败，请重新播放'); } };
    el.addEventListener('timeupdate',tick); el.addEventListener('durationchange',tick); el.addEventListener('play',play); el.addEventListener('pause',pause); el.addEventListener('error',fail);
    return () => { el.removeEventListener('loadeddata', frame); el.removeEventListener('emptied', frame); reset(); el.remove(); el.removeEventListener('timeupdate',tick); el.removeEventListener('durationchange',tick); el.removeEventListener('play',play); el.removeEventListener('pause',pause); el.removeEventListener('error',fail); };
  },[reset]);
  async function toggle() {
    const el = element.current!;
    if (!eligible.current || !selected.current || preparingRef.current) return;
    if (selectionFailed.current && selectionRequest.current.operation === 'selectPart') { retryPlayback(); return; }
    selectionFailed.current = false;
    if (playbackReady.current && engine.current) {
      if (!el.paused) { playIntent.current = false; el.pause(); } else { playIntent.current = true; try { await el.play(); setError(''); } catch { setError('无法开始播放，请重试'); } } return;
    }
    preparingRef.current = true; playIntent.current = true; setPreparing(true); setError(''); const id = ++requestId.current;
    try {
      const [source, { MediaPlayer }] = await Promise.all([
        biliRequest<Playback>('playback'), import('dashjs'),
      ]);
      if (id !== requestId.current) return;
      const supported = source.qualities.filter(q => window.MediaSource?.isTypeSupported(`video/mp4; codecs="${q.codec}"`));
      if (!supported.length) throw new Error('当前桌面环境不支持此视频编码');
      const initial = supported.find(q => q.id === source.initialQuality) || supported[0];
      setQualities(supported); updateQuality(initial.id); engine.current?.reset();
      const player = MediaPlayer().create(); engine.current = player;
      player.updateSettings({ debug: { logLevel: 0 }, streaming: { abr: { autoSwitchBitrate: { video: false, audio: false } }, retryAttempts: { MPD: 0, MediaSegment: 0, InitializationSegment: 0 }, cacheInitSegments: true } });
      player.on(MediaPlayer.events.STREAM_INITIALIZED, () => {
        if (id !== requestId.current) return;
        player.setRepresentationForTypeById('video',initial.id,true);
        el.playbackRate = preferenceRef.current.rate; el.volume = preferenceRef.current.volume;
        playbackReady.current = true; preparingRef.current = false; setPreparing(false);
        if (resumeTime.current > 0) { player.seek(Math.min(resumeTime.current, Math.max(0,(selected.current?.duration || 0) - 1))); resumeTime.current = 0; }
        if (playIntent.current && eligible.current && hosts.current[preferred.current]?.isConnected && el.isConnected) void el.play().catch(() => setError('请点击播放开始观看'));
      });
      player.on(MediaPlayer.events.ERROR, () => {
        if (id !== requestId.current) return;
        el.pause(); playbackReady.current = false; preparingRef.current = false; setPreparing(false); setError('播放请求失败，请重新播放');
      });
      player.initialize(el,source.manifest,false);
    } catch (e) { if (id === requestId.current) { setError((e as Error).message); preparingRef.current = false; setPreparing(false); } }
  };
  const setQuality = (id: string) => {
    if (!engine.current || !qualities.some(q => q.id === id)) return;
    try { engine.current.setRepresentationForTypeById('video',id,true); updateQuality(id); } catch { setError('画质切换失败，请重试'); }
  };
  const playSearchVideo = async (bvid: string, resume?: { cid?: number; time?: number }) => {
    if (!eligible.current) throw new Error('请先登录并完成 B站账号验证');
    const current = stateRef.current;
    const existing = current.page !== 'home' && current.threads.find(t => t.id === current.activeThread);
    const targetThread = existing ? existing.id : crypto.randomUUID();
    selectionRequest.current = { operation: 'selectVideo', bvid, resume };
    selectionFailed.current = false;
    reset(); const id = requestId.current;
    setLoading(true); setError(''); setVideo(null); selected.current = null;
    try {
      const info = await biliRequest<VideoInfo>('selectVideo', resume?.cid ? { bvid, cid: resume.cid } : bvid);
      if (id !== requestId.current || !eligible.current) throw new Error('选片已取消');
      selected.current = info; setVideo(info); setDuration(info.duration);
      resumeTime.current = Math.max(0, Number(resume?.time) || 0);
      setOwnerThread(targetThread); preferred.current = 'chat'; setPlacement('chat');
      if (!existing) {
        dispatch({ type: 'NEW_THREAD', id: targetThread });
        dispatch({ type: 'UPDATE_THREAD', id: targetThread, patch: { title: info.title } });
      } else dispatch({ type: 'SELECT_THREAD', id: targetThread });
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      if (id !== requestId.current || !eligible.current) throw new Error('选片已取消');
      attach();
      setLoading(false);
      void toggle();
    } catch (e) {
      if (id === requestId.current) setError((e as Error).message);
      throw e;
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  };
  const selectPart = async (cid: number) => {
    const currentVideo = selected.current;
    if (!eligible.current || !currentVideo || !currentVideo.parts.some(part => part.cid === cid)) return;
    // Keep the current video's list available while another part is loading or failed.
    selectionRequest.current = { operation: 'selectPart', bvid: currentVideo.bvid, cid };
    selectionFailed.current = false;
    reset(); const id = requestId.current;
    setPendingPart(cid); setLoading(true); setError('');
    try {
      const info = await biliRequest<VideoInfo>('selectPart', { bvid: currentVideo.bvid, cid });
      if (id !== requestId.current || !eligible.current) return;
      selected.current = info; setVideo(info); setDuration(info.duration);
      setPendingPart(null); setLoading(false);
      // A deliberate part selection starts from zero, without moving the shared player.
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      if (id !== requestId.current || !eligible.current) return;
      attach(); void toggle();
    } catch (e) {
      if (id === requestId.current) { selectionFailed.current = true; setError((e as Error).message); }
    } finally {
      if (id === requestId.current) { setPendingPart(null); setLoading(false); }
    }
  };
  const move = (to: Placement) => {
    movingPlayback.current = !element.current!.paused;
    preferred.current = to; setPlacement(to);
    const thread = ownerThread || stateRef.current.activeThread || 'desktop-demo-layout';
    setOwnerThread(thread); dispatch({ type: 'SELECT_THREAD', id: thread });
    if (to === 'dock') { dispatch({ type: 'SET', value: { panelOpen: true } }); dispatch({ type: 'SETTINGS', value: { videoOpen: true } }); }
    requestAnimationFrame(attach);
  };
  const setVolume = (value: number) => {
    const next = Math.max(0, Math.min(1, value));
    if (next > 0) lastAudible.current = next;
    element.current!.volume = next; updateVolume(next); updatePreferences({ volume: next });
  };
  const setRate = (rate: number) => {
    if (!PLAYBACK_RATES.includes(rate)) return;
    element.current!.playbackRate = rate; updatePreferences({ rate });
  };
  const extras = useVideoExtras(video, account.eligible && !loading, preferences.subtitleLanguage, preferences.danmaku.enabled);
  const retryPlayback = () => {
    if (selected.current && !selectionFailed.current) { void toggle(); return; }
    const request = selectionRequest.current;
    if (request.operation === 'selectPart' && request.cid) void selectPart(request.cid);
    else if (request.restore) void loadSelection(request.operation, false, request.restore);
    else if (request.operation === 'selectVideo' && request.bvid) void playSearchVideo(request.bvid,request.resume).catch(() => {});
    else void loadSelection(request.operation, true);
  };
  return <Context.Provider value={{ video, loading, hasFrame, preparing, error, playing, time, duration, volume, qualities, quality, placement, ownerThread, pendingPart,
    ...extras, preferences, updatePreferences, setRate, toggleMute: () => setVolume(element.current!.volume === 0 ? lastAudible.current : 0),
    next: () => loadSelection('nextVideo', true), previous: () => loadSelection('previousVideo', true), retryPlayback,
    getMediaElement: () => element.current!,
    refresh, toggle, playSearchVideo, selectPart, seek: value => { if (playbackReady.current) { const target = Math.max(0,Math.min(value,duration)); element.current!.currentTime = target; setTime(target); } },
    setVolume, setQuality, move, register }}>{children}</Context.Provider>;
}
