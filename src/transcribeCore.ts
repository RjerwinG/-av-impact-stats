import { env, pipeline } from "@huggingface/transformers";

const SAMPLE_RATE = 16000;
const CHUNK_SECONDS = 30;

interface ProgressUpdate {
  status?: string;
  progress?: number;
  loaded?: number;
  total?: number;
  file?: string;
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

export interface TranscriptPiece {
  text: string;
  start: number;
}

export type TranscribeMessage =
  | { type: "progress"; info: ProgressUpdate }
  | { type: "chunk"; index: number; total: number }
  | { type: "done"; chunks: TranscriptPiece[] }
  | { type: "error"; stage: string; message: string };

const models = new Map<string, Transcriber>();

function configureRuntime(): void {
  env.allowLocalModels = false;
  try {
    env.useBrowserCache = true;
  } catch {
    env.useBrowserCache = false;
  }
  const wasm = env.backends?.onnx?.wasm as { numThreads?: number; proxy?: boolean } | undefined;
  if (wasm) {
    wasm.numThreads = 1;
    wasm.proxy = false;
  }
}

async function loadModel(modelId: string): Promise<Transcriber> {
  const cached = models.get(modelId);
  if (cached) return cached;
  configureRuntime();
  const options = {
    dtype: "q8" as const,
    device: "wasm" as const,
    progress_callback: (info: ProgressUpdate) => {
      progressSink?.(info);
    },
  };
  try {
    const created = await pipeline("automatic-speech-recognition", modelId, options);
    const transcriber = created as unknown as Transcriber;
    models.set(modelId, transcriber);
    return transcriber;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/cache|Cache/i.test(message)) throw error;
    env.useBrowserCache = false;
    const created = await pipeline("automatic-speech-recognition", modelId, options);
    const transcriber = created as unknown as Transcriber;
    models.set(modelId, transcriber);
    return transcriber;
  }
}

let progressSink: ((info: ProgressUpdate) => void) | null = null;

export async function transcribePcm(
  audio: Float32Array,
  modelId: string,
  emit: (message: TranscribeMessage) => void
): Promise<void> {
  progressSink = (info) => emit({ type: "progress", info });
  let model: Transcriber;
  try {
    model = await loadModel(modelId);
  } catch (error) {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    const stage = /wasm|onnx|runtime|SharedArrayBuffer|thread/i.test(message) ? "load runtime" : "download model";
    emit({ type: "error", stage, message });
    return;
  } finally {
    progressSink = null;
  }
  const chunkSamples = CHUNK_SECONDS * SAMPLE_RATE;
  const total = Math.max(1, Math.ceil(audio.length / chunkSamples));
  const pieces: TranscriptPiece[] = [];
  try {
    for (let index = 0; index < total; index++) {
      const startSample = index * chunkSamples;
      const slice = audio.subarray(startSample, Math.min(audio.length, startSample + chunkSamples));
      emit({ type: "chunk", index: index + 1, total });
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
  } catch (error) {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    emit({ type: "error", stage: "transcribe", message });
    return;
  }
  emit({ type: "done", chunks: pieces });
}

export function iosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const agent = navigator.userAgent || "";
  return /iPad|iPhone|iPod/.test(agent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export const WHISPER_BASE = "onnx-community/whisper-base.en";
export const WHISPER_TINY = "onnx-community/whisper-tiny.en";
