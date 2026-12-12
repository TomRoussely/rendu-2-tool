import { analyzeChannels } from "./audio-analysis";
self.onmessage = (
  event: MessageEvent<{ channels: Float32Array[]; sampleRate: number }>,
) => {
  try {
    self.postMessage({
      result: analyzeChannels(event.data.channels, event.data.sampleRate),
    });
  } catch (e) {
    self.postMessage({
      error: e instanceof Error ? e.message : "Analyse impossible.",
    });
  }
};
