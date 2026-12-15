import { pipeline, env } from "@huggingface/transformers";

env.allowLocalModels = false;
env.useBrowserCache = true;

const MODEL_ID = "onnx-community/whisper-base.en";
const SAMPLE_RATE = 16000;
const CHUNK_SECONDS = 30;

interface ProgressUpdate {
  status?: string;
  progress?: number;
  loaded?: number;
  total?: number;
  file?: string;
  name?: string;
}

interface TranscriptChunk {
  text: string;
  timestamp?: [number, number | null];
}

interface TranscriptResult {
  text: string;
  chunks?: TranscriptChunk[];
}

type Transcriber = (audio: Float32Array, options: Record<string, unknown>) => Promise<TranscriptResult>;

let transcriber: Transcriber | null = null;

const scope = self as unknown as {
  onmessage: ((event: MessageEvent) => void) | null;
  postMessage: (message: unknown) => void;
};

async function loadModel(): Promise<Transcriber> {
  if (transcriber) return transcriber;
  const created = await pipeline("automatic-speech-recognition", MODEL_ID, {
    dtype: "q8",
    device: "wasm",
    progress_callback: (info: ProgressUpdate) => {
      scope.postMessage({ type: "progress", info });
    },
  });
  transcriber = created as unknown as Transcriber;
  return transcriber;
}

scope.onmessage = (event: MessageEvent) => {
  const audio = (event.data as { audio?: Float32Array }).audio;
  if (!audio) return;
  void transcribe(audio);
};

async function transcribe(audio: Float32Array): Promise<void> {
  try {
    const model = await loadModel();
    const chunkSamples = CHUNK_SECONDS * SAMPLE_RATE;
    const total = Math.max(1, Math.ceil(audio.length / chunkSamples));
    const pieces: { text: string; start: number }[] = [];
    for (let index = 0; index < total; index++) {
      const startSample = index * chunkSamples;
      const slice = audio.subarray(startSample, Math.min(audio.length, startSample + chunkSamples));
      scope.postMessage({ type: "chunk", index: index + 1, total });
      const output = await model(slice, {
        return_timestamps: true,
        chunk_length_s: CHUNK_SECONDS,
      });
      const offset = startSample / SAMPLE_RATE;
      const chunks = output.chunks;
      if (chunks && chunks.length > 0) {
        for (const chunk of chunks) {
          const text = chunk.text.trim();
          if (!text) continue;
          pieces.push({ text, start: offset + (chunk.timestamp?.[0] ?? 0) });
        }
      } else if (output.text.trim()) {
        pieces.push({ text: output.text.trim(), start: offset });
      }
    }
    scope.postMessage({ type: "done", chunks: pieces });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    scope.postMessage({ type: "error", message });
  }
}
