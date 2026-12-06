/**
 * Videos and audio streams hosted on Bunny Stream (Library 830999).
 * Keeping these GUIDs on the backend ensures links are only returned after passcode verification.
 */
export const BUNNY_CDN_HOST = 'vz-80357266-700.b-cdn.net';
export const BUNNY_LIBRARY_ID = 830999;

export const STREAM_LINK_TTL_SECONDS = 6 * 60 * 60;

export type StreamTrackConfig = {
  videoId: string;
  audioId?: string;
  downloadFile: string;
  audioFile?: string;
  videoAudioFallbackFile?: string;
  titleMatchers: string[];
};

export type StreamAlbum = {
  passcodes: string[];
  libraryId: number;
  cdnHost: string;
  tracks: Record<number, StreamTrackConfig>;
};

export const STREAM_ALBUMS: Record<string, StreamAlbum> = {
  pain: {
    passcodes: ['PAIN'],
    libraryId: BUNNY_LIBRARY_ID,
    cdnHost: BUNNY_CDN_HOST,
    tracks: {
      1: {
        videoId: 'fe96cfd9-b4f3-45dd-a4e3-fc2f7ba909e5',
        audioId: '9adc0c60-0bb2-4330-93c1-c41651d07f7b',
        downloadFile: 'play_1080p.mp4',
        audioFile: 'play_720p.mp4',
        titleMatchers: ['jah light'],
      },
      2: {
        videoId: '3b8557ce-4915-4228-8e17-e1783deaf659',
        audioId: '96309790-e489-4d4e-8a66-1e3eec4a2e6f',
        downloadFile: 'play_1080p.mp4',
        audioFile: 'play_720p.mp4',
        titleMatchers: ['elevation'],
      },
      3: {
        videoId: '5df25c18-b00e-4732-aef6-32711483f306',
        audioId: '103c38ea-2c4f-4a22-a32f-e27288de03f6',
        downloadFile: 'play_1080p.mp4',
        audioFile: 'play_720p.mp4',
        titleMatchers: ['master sculpture'],
      },
      4: {
        videoId: 'f434120e-d405-47a0-9f80-d41b14d85cfc',
        audioId: '12a9cf1c-a529-4acc-a9ee-040371e5870d',
        downloadFile: 'play_1080p.mp4',
        audioFile: 'play_720p.mp4',
        titleMatchers: ['lift my hands'],
      },
      5: {
        videoId: 'df2eec77-55b6-4d7a-8ac6-c75ea5f724b2',
        audioId: '46379726-db7d-4cb8-a623-7ee21aa79d51',
        downloadFile: 'play_1080p.mp4',
        audioFile: 'play_720p.mp4',
        titleMatchers: ['riding with god', 'ride with god'],
      },
      6: {
        videoId: '65ffa838-b727-47da-9025-65108906b9aa',
        audioId: 'a5242a3e-06d7-4e0c-bb8b-c7e8b193537f',
        downloadFile: 'play_1080p.mp4',
        audioFile: 'play_720p.mp4',
        titleMatchers: ['lessons from the storm'],
      },
      7: {
        videoId: '499be316-3d5d-479b-a728-45ad72edb916',
        audioId: '38e71448-fcee-40ec-84dd-9116561dd441',
        downloadFile: 'play_1080p.mp4',
        audioFile: 'play_720p.mp4',
        titleMatchers: ['blessings on the way'],
      },
      8: {
        videoId: '1752427d-1c3e-458c-b367-56f2e281d382',
        audioId: 'a11546b7-250b-4137-ad05-d945ab01d0b5',
        downloadFile: 'play_1080p.mp4',
        audioFile: 'play_720p.mp4',
        titleMatchers: ['worth more'],
      },
      9: {
        videoId: '6367c764-ec21-42d0-98e5-646045c1d3f3',
        audioId: '11ad8b92-3741-4a6d-8ca7-2b6f1c5b06e5',
        downloadFile: 'play_1080p.mp4',
        audioFile: 'play_720p.mp4',
        titleMatchers: ['net worth'],
      },
      10: {
        videoId: '09b878cf-4ab9-4e47-b4cf-e0d94ff7b99d',
        audioId: '2bf581d8-98d2-4498-b69e-5b790bd861e2',
        downloadFile: 'play_1080p.mp4',
        audioFile: 'play_720p.mp4',
        titleMatchers: ['real friends'],
      },
      11: {
        videoId: 'c542770d-0b1b-4d86-af27-3f82d7af5433',
        downloadFile: 'play_1080p.mp4',
        audioFile: 'play_720p.mp4',
        videoAudioFallbackFile: 'play_480p.mp4',
        titleMatchers: ['mask off'],
      },
      12: {
        videoId: '6000945c-75ed-41fa-9d9f-6582f2efad47',
        audioId: '5a2e6806-38d0-4eac-8203-812891b23b13',
        downloadFile: 'play_1080p.mp4',
        audioFile: 'play_720p.mp4',
        titleMatchers: ['blessings on the way (remix'],
      },
    },
  },
};
