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

export async function recordShortClip(durationMs = 3000): Promise<{
  data: string;
  mimeType: string;
  durationMs: number;
}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone access is not available in this browser.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = pickSupportedAudioMimeType();
  const chunks: BlobPart[] = [];

  try {
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
      : new MediaRecorder(stream);

    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      }, durationMs);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };
      recorder.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Recording failed. Please check microphone permissions.'));
      };
      recorder.onstop = () => {
        window.clearTimeout(timer);
        resolve();
      };
      recorder.start();
    });

    const resolvedMime = (mimeType || chunks[0]?.toString() || 'audio/webm').split(';')[0];
    const finalMime = resolvedMime.startsWith('audio/') ? resolvedMime : 'audio/webm';
    const blob = new Blob(chunks, { type: finalMime });
    const data = await blobToBase64(blob);
    return { data, mimeType: finalMime, durationMs };
  } finally {
    stream.getTracks().forEach((track) => track.stop());
  }
}
