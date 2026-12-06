import { parseDuration, safeFileName } from './utils';

/**
 * Turn the track lists defined in the album sections into the shape the
 * YouTube-style player understands: a prioritized list of sources per mode.
 */

const youtubeThumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/* ------------------------------------------------------------------ */
/* Love is Blind 2026 (Google Drive files via the backend proxy)       */
/* ------------------------------------------------------------------ */

export function buildLoveAlbum(tracks, apiBase) {
  // Drive refuses to serve files to <audio>/<video> on other sites, so playback goes through our backend.
  const proxy = (id, confirm = false) =>
    `${apiBase}/api/download/drive-audio?id=${encodeURIComponent(id)}${confirm ? '&confirm=t' : ''}`;
  // Track 3 has no separate audio master: its audio is streamed from the video file.
  const audioUrl = (t) => (t.audioId ? proxy(t.audioId) : proxy(t.videoId, true));

  return {
    id: 'love-is-blind-2026',
    title: 'Love is Blind 2026',
    artist: 'J.A.S.E, Amina, Arion, Chikorus YL',
    accent: '#ff4d6d',
    cover: '/love_is_blind_cover.jpg',
    defaultMode: 'audio',
    tracks: tracks.map((t) => ({
      id: `love-${t.num}`,
      num: t.num,
      title: t.title,
      credits: t.credits,
      durationLabel: t.duration,
      duration: parseDuration(t.duration),
      audioId: t.audioId,
      thumbnail: t.videoId ? `https://drive.google.com/thumbnail?id=${t.videoId}&sz=w640` : undefined,
      audio: [{ type: 'html5', src: audioUrl(t) }],
      video: t.videoId
        ? [
          { type: 'html5', src: proxy(t.videoId, true), timeout: 20000 },
          // Last resort: Google Drive's own embed (its own controls, not ours).
          { type: 'iframe', src: `https://drive.google.com/file/d/${t.videoId}/preview` },
        ]
        : [],
      downloads: [
        // Track 3 has no WAV master, so it only offers the video.
        ...(t.audioId
          ? [{
            key: 'audio',
            label: 'Audio (WAV)',
            href: `${proxy(t.audioId)}&download=${encodeURIComponent(`${safeFileName(t.title)}.wav`)}`,
            filename: `${safeFileName(t.title)}.wav`,
            strategy: 'link',
          }]
          : []),
        ...(t.videoId
          ? [{
            key: 'video',
            label: 'Video (MP4)',
            href: `https://drive.usercontent.google.com/download?id=${t.videoId}&export=download&confirm=t`,
            filename: `${safeFileName(t.title)}.mp4`,
            strategy: 'link',
          }]
          : []),
      ],
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Turning My Pain into Purpose (YouTube)                              */
/* ------------------------------------------------------------------ */

/** The album's typographic cover, scaled to any size with container query units. */
export function PainCover() {
  return (
    <div
      className="absolute inset-0 bg-[#f5f5f5] text-[#0a0a0a] overflow-hidden"
      style={{ containerType: 'size' }}
      aria-hidden="true"
    >
      <div className="absolute inset-0 flex flex-col items-center justify-between py-[7cqh] leading-none">
        <span className="font-black tracking-tighter" style={{ fontSize: '11cqw' }}>TURNING</span>
        <span className="font-medium" style={{ fontSize: '6cqw' }}>MY</span>
        <span className="font-black tracking-tighter" style={{ fontSize: '27cqw' }}>PAIN</span>
        <span className="italic" style={{ fontSize: '9cqw', fontFamily: 'Georgia, serif' }}>into</span>
        <span className="font-black tracking-tighter" style={{ fontSize: '15cqw' }}>PURPOSE</span>
      </div>
      <svg className="absolute inset-0 w-full h-full opacity-[0.06]" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d="M0 100 L100 0 L100 100 Z" fill="#0a0a0a" />
      </svg>
    </div>
  );
}

/**
 * `streams` holds the Bunny Stream playback & download links returned by the backend
 * after verifying the passcode. Tracks marked `protectedVideo` never fall back to YouTube.
 */
export function buildPainAlbum(tracks, streams = null) {
  // Drive refuses to serve files to <audio>/<video> on other sites, so these only
  // work as downloads. The browser saves them directly and shows its own progress.
  const driveDownload = (id) => `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`;

  const audioSources = (t, stream) => {
    const sources = [];
    if (stream?.audio) sources.push({ type: 'html5', src: stream.audio, timeout: 15000 });
    if (t.youtubeId) sources.push({ type: 'youtube', id: t.youtubeId });
    return sources;
  };

  const videoSources = (t, stream) => {
    if (stream) {
      const sources = [{ type: 'html5', src: stream.hls, timeout: 20000 }];
      if (stream.videoFallback) sources.push({ type: 'html5', src: stream.videoFallback, timeout: 20000 });
      if (!t.protectedVideo && t.youtubeId) sources.push({ type: 'youtube', id: t.youtubeId });
      return sources;
    }
    return t.protectedVideo || !t.youtubeId ? [] : [{ type: 'youtube', id: t.youtubeId }];
  };

  // Bunny's frames for the seek bar: 6x6 sheets of a 16:9 video, one frame every 2 seconds.
  const seekPreviews = (stream) => (stream?.seekPreviews
    ? { base: stream.seekPreviews, stepSeconds: 2, columns: 6, cellWidth: 300, cellHeight: 168 }
    : null);

  const audioDownloads = (t, stream) => {
    if (t.driveAudioId) {
      return [{
        key: 'audio',
        label: 'Audio',
        href: driveDownload(t.driveAudioId),
        filename: `${safeFileName(t.title)}.m4a`,
        strategy: 'link',
      }];
    }
    if (stream?.audioDownload) {
      return [{
        key: 'audio',
        label: 'Audio',
        href: stream.audioDownload,
        filename: `${safeFileName(t.title)}.mp4`,
        strategy: 'blob',
        fallbackHref: stream.audioDownload,
      }];
    }
    return [];
  };

  const videoDownloads = (t, stream) => {
    const filename = `${safeFileName(t.title)}.mp4`;
    const fallbackHref = t.driveVideoId && !t.protectedVideo
      ? driveDownload(t.driveVideoId)
      : stream?.videoDownload;
    // Bunny doesn't send Content-Disposition: attachment, so fetch via CORS to save with the track title.
    if (stream?.videoDownload) {
      return [{
        key: 'video',
        label: 'Video',
        href: stream.videoDownload,
        filename,
        strategy: 'blob',
        fallbackHref,
      }];
    }
    return t.protectedVideo || !t.driveVideoId
      ? []
      : [{ key: 'video', label: 'Video', href: driveDownload(t.driveVideoId), filename, strategy: 'link' }];
  };

  return {
    id: 'turning-my-pain-into-purpose',
    title: 'Turning My Pain into Purpose',
    artist: 'J.A.S.E., Amina, and Arion',
    accent: '#ff6b35',
    CoverComponent: PainCover,
    defaultMode: 'audio',
    tracks: tracks.map((t) => {
      const stream = streams?.tracks?.[t.num];
      return {
        id: `pain-${t.num}`,
        num: t.num,
        title: t.title,
        credits: t.credits,
        durationLabel: t.duration,
        duration: parseDuration(t.duration),
        thumbnail: stream?.thumbnail || youtubeThumb(t.youtubeId),
        sessionArtwork: youtubeThumb(t.youtubeId),
        audio: audioSources(t, stream),
        video: videoSources(t, stream),
        previews: seekPreviews(stream),
        downloads: [
          ...audioDownloads(t, stream),
          ...videoDownloads(t, stream),
        ],
      };
    }),
  };
}
