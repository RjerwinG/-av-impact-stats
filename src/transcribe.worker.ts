import { transcribePcm } from "./transcribeCore";

const scope = self as unknown as {
  onmessage: ((event: MessageEvent) => void) | null;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (event: MessageEvent) => {
  const data = event.data as { audio?: Float32Array; modelId?: string };
  if (!data.audio) return;
  void transcribePcm(data.audio, data.modelId ?? "onnx-community/whisper-tiny.en", (message) => {
    scope.postMessage(message);
  }).catch((error: unknown) => {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    scope.postMessage({ type: "error", stage: "transcribe", message });
  });
};
