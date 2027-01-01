export const SPEECH_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  channelCount: 1,
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

export const SPEECH_AUDIO_BITRATE = 24000;

export function pickSupportedAudioMimeType(): string {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return 'audio/webm';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Failed to read audio buffer.'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode audio clip.'));
    reader.readAsDataURL(blob);
  });
}

export async function recordShortClip(
  durationMs = 3000,
  signal?: AbortSignal
): Promise<{
  data: string;
  mimeType: string;
  durationMs: number;
}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone access is not available in this browser.');
  }
  if (signal?.aborted) {
    throw new DOMException('Recording cancelled.', 'AbortError');
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: SPEECH_AUDIO_CONSTRAINTS });
  const mimeType = pickSupportedAudioMimeType();
  const chunks: BlobPart[] = [];

  try {
    if (signal?.aborted) {
      throw new DOMException('Recording cancelled.', 'AbortError');
    }

    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: SPEECH_AUDIO_BITRATE })
      : new MediaRecorder(stream);

    await new Promise<void>((resolve, reject) => {
      const cleanupAbort = () => {
        signal?.removeEventListener('abort', onAbort);
      };

      const onAbort = () => {
        window.clearTimeout(timer);
        if (recorder.state === 'recording') {
          recorder.stop();
        }
        cleanupAbort();
        reject(new DOMException('Recording cancelled.', 'AbortError'));
      };

      const timer = window.setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      }, durationMs);

      signal?.addEventListener('abort', onAbort, { once: true });

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };
      recorder.onerror = () => {
        window.clearTimeout(timer);
        cleanupAbort();
        reject(new Error('Recording failed. Please check microphone permissions.'));
      };
      recorder.onstop = () => {
        window.clearTimeout(timer);
        cleanupAbort();
        resolve();
      };
      recorder.start();
    });

    const rawMime = (mimeType || 'audio/webm').split(';')[0];
    const finalMime = rawMime.startsWith('audio/') ? rawMime : 'audio/webm';
    const blob = new Blob(chunks, { type: finalMime });
    if (blob.size === 0) {
      throw new Error('No audio was captured. Please check your microphone and try again.');
    }
    const data = await blobToBase64(blob);
    return { data, mimeType: finalMime, durationMs };
  } finally {
    stream.getTracks().forEach((track) => track.stop());
  }
}
