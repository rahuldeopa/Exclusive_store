import crypto from 'crypto';
import { prisma } from '../config/db';
import { env } from '../config/env';
import { STREAM_ALBUMS, STREAM_LINK_TTL_SECONDS, StreamAlbum } from '../config/bunny';

type BunnyVideoItem = {
  guid: string;
  title: string;
  dateUploaded?: string;
  availableResolutions?: string;
  hasMP4Fallback?: boolean;
};

type LibrarySnapshot = {
  fetchedAt: number;
  items: BunnyVideoItem[];
  tokenAuthEnabled: boolean;
};

const LIBRARY_CACHE_TTL_MS = 5 * 60 * 1000;
const libraryCache = new Map<number, LibrarySnapshot>();

function buildLinkFactory(cdnHost: string, guid: string, expires: number, cdnTokenKey: string) {
  if (!cdnTokenKey) {
    return (file: string) => `https://${cdnHost}/${guid}/${file}`;
  }

  // Bunny path-style HMAC token covers the whole item folder (needed for relative HLS segments).
  const tokenPath = `/${guid}/`;
  const hash = crypto
    .createHmac('sha256', cdnTokenKey)
    .update(`${tokenPath}${expires}token_path=${tokenPath}`)
    .digest('base64url');

  const signedFolder = `https://${cdnHost}/bcdn_token=HS256-${hash}&expires=${expires}&token_path=${encodeURIComponent(tokenPath)}/${guid}`;
  return (file: string) => `${signedFolder}/${file}`;
}

function highestMp4File(availableResolutions?: string, preferred = 'play_1080p.mp4'): string {
  if (!availableResolutions) return preferred;
  const resolutions = availableResolutions.split(',').map((r) => r.trim());
  const preferredRes = preferred.replace(/^play_|\.mp4$/g, '');
  if (resolutions.includes(preferredRes)) return preferred;
  for (const candidate of ['1080p', '720p', '480p', '360p', '240p']) {
    if (resolutions.includes(candidate)) return `play_${candidate}.mp4`;
  }
  return preferred;
}

function normalizeTitle(value: string): string {
  return value.toLowerCase().replace(/\.(mp4|wav|m4a|mp3)$/i, '').replace(/\s+/g, ' ').trim();
}

function findLatestByKind(items: BunnyVideoItem[], matchers: string[], ext: 'mp4' | 'wav'): BunnyVideoItem | undefined {
  const candidates = items.filter((item) => {
    const raw = item.title.toLowerCase().trim();
    if (!raw.endsWith(`.${ext}`)) return false;
    const base = normalizeTitle(raw);
    return matchers.some((m) => {
      if (m.includes('remix')) return base.includes('remix') && base.includes('blessings');
      if (m === 'blessings on the way') return base === 'blessings on the way';
      return base.includes(m);
    });
  });
  if (!candidates.length) return undefined;
  return candidates.sort((a, b) => new Date(b.dateUploaded || 0).getTime() - new Date(a.dateUploaded || 0).getTime())[0];
}

async function getLibrarySnapshot(libraryId: number, fallbackVideoId: string): Promise<LibrarySnapshot | null> {
  const apiKey = env.BUNNY_API_KEY || env.BUNNY_TOKEN_KEY;
  if (!apiKey) return null;

  const cached = libraryCache.get(libraryId);
  if (cached && Date.now() - cached.fetchedAt < LIBRARY_CACHE_TTL_MS) {
    return cached;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const [videosRes, playRes] = await Promise.all([
      fetch(`https://video.bunnycdn.com/library/${libraryId}/videos?itemsPerPage=100`, {
        headers: { AccessKey: apiKey, Accept: 'application/json' },
        signal: controller.signal,
      }),
      fetch(`https://video.bunnycdn.com/library/${libraryId}/videos/${fallbackVideoId}/play`, {
        headers: { AccessKey: apiKey, Accept: 'application/json' },
        signal: controller.signal,
      }).catch(() => null),
    ]);
    clearTimeout(timeout);

    if (!videosRes.ok) return cached || null;
    const videosJson = (await videosRes.json()) as { items?: BunnyVideoItem[] };
    const playJson = playRes && playRes.ok
      ? ((await playRes.json()) as { tokenAuthEnabled?: boolean })
      : null;

    const snapshot: LibrarySnapshot = {
      fetchedAt: Date.now(),
      items: videosJson.items || [],
      tokenAuthEnabled: Boolean(playJson?.tokenAuthEnabled),
    };
    libraryCache.set(libraryId, snapshot);
    return snapshot;
  } catch {
    return cached || null;
  }
}

function resolveSigningKey(snapshot: LibrarySnapshot | null): string {
  if (env.BUNNY_CDN_TOKEN_KEY) return env.BUNNY_CDN_TOKEN_KEY;
  if (snapshot?.tokenAuthEnabled && env.BUNNY_TOKEN_KEY && env.BUNNY_TOKEN_KEY !== env.BUNNY_API_KEY) {
    return env.BUNNY_TOKEN_KEY;
  }
  return '';
}

/** Playback and download links for an album, issued only after passcode verification. */
export async function getAlbumStreamsService(albumId: string, passcode: string) {
  const album: StreamAlbum | undefined = STREAM_ALBUMS[albumId];
  const now = new Date();

  const accessCode = album?.passcodes.includes(passcode.trim().toUpperCase())
    ? await prisma.accessCode.findFirst({
      where: {
        code: { equals: passcode.trim(), mode: 'insensitive' },
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: { id: true },
    })
    : null;

  if (!accessCode) {
    throw { status: 401, message: 'Invalid or expired passcode' };
  }

  const libraryId = env.BUNNY_LIBRARY_ID || album.libraryId;
  const firstVideoId = Object.values(album.tracks)[0]?.videoId || '';
  const snapshot = await getLibrarySnapshot(libraryId, firstVideoId);
  const cdnTokenKey = resolveSigningKey(snapshot);
  const expires = Math.floor(now.getTime() / 1000) + STREAM_LINK_TTL_SECONDS;

  const tracks = Object.fromEntries(
    Object.entries(album.tracks).map(([num, cfg]) => {
      const liveVideo = snapshot?.items.length ? findLatestByKind(snapshot.items, cfg.titleMatchers, 'mp4') : undefined;
      const liveAudio = snapshot?.items.length ? findLatestByKind(snapshot.items, cfg.titleMatchers, 'wav') : undefined;

      const videoGuid = liveVideo?.guid || cfg.videoId;
      const audioGuid = liveAudio?.guid || cfg.audioId;

      const videoFile = highestMp4File(liveVideo?.availableResolutions, cfg.downloadFile);
      const audioFile = highestMp4File(liveAudio?.availableResolutions, cfg.audioFile || 'play_720p.mp4');

      const videoLink = buildLinkFactory(album.cdnHost, videoGuid, expires, cdnTokenKey);
      const audioLink = audioGuid ? buildLinkFactory(album.cdnHost, audioGuid, expires, cdnTokenKey) : null;

      const audioPlaybackUrl = audioLink
        ? audioLink(audioFile)
        : videoLink(cfg.videoAudioFallbackFile || 'play_480p.mp4');

      return [
        num,
        {
          hls: videoLink('playlist.m3u8'),
          videoFallback: videoLink(videoFile),
          videoDownload: videoLink(videoFile),
          audio: audioPlaybackUrl,
          audioDownload: audioLink ? audioLink(audioFile) : undefined,
          thumbnail: videoLink('thumbnail.jpg'),
          seekPreviews: videoLink('seek/'),
        },
      ];
    })
  );

  return { expiresAt: expires * 1000, tracks };
}
