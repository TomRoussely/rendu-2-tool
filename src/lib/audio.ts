import type { AudioAnalysis } from "./types";
export async function decodeAudio(file: File): Promise<AudioAnalysis> {
  if (!/\.(mp3|wav|ogg)$/i.test(file.name))
    throw new Error("Format incompatible. Choisis un fichier MP3, WAV ou OGG.");
  if (file.size > 80 * 1024 * 1024)
    throw new Error("Fichier trop volumineux : maximum 80 Mo.");
  const context = new OfflineAudioContext(1, 1, 44100);
  let buffer: AudioBuffer;
  try {
    buffer = await context.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error(
      "Impossible de décoder ce fichier. Essaie un autre MP3, WAV ou OGG.",
    );
  }
  if (buffer.duration < 0.1)
    throw new Error("Le son doit durer au moins 0,1 seconde.");
  if (buffer.duration > 900)
    throw new Error(
      "Durée maximale : 15 minutes. Exporte un passage plus court.",
    );
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i).slice(),
  );
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./audio.worker.ts", import.meta.url));
    const timer = setTimeout(() => {
      worker.terminate();
      reject(new Error("Analyse trop longue. Essaie un fichier plus court."));
    }, 90000);
    const end = () => {
      clearTimeout(timer);
      worker.terminate();
    };
    worker.onmessage = (e) => {
      end();
      if (e.data.error) reject(new Error(e.data.error));
      else resolve(e.data.result);
    };
    worker.onerror = () => {
      end();
      reject(new Error("Le moteur d’analyse ne peut pas démarrer."));
    };
    worker.postMessage({ channels, sampleRate: buffer.sampleRate }, [
      ...channels.map((channel) => channel.buffer),
    ]);
  });
}
