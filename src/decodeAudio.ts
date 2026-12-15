export interface DecodedAudio {
  samples: Float32Array;
  sampleRate: number;
}

export async function decodeRecording(bytes: ArrayBuffer, audioContext?: AudioContext): Promise<Float32Array> {
  const errors: string[] = [];
  if (audioContext) {
    try {
      const buffer = await decodeWithWebAudio(audioContext, bytes);
      return resampleMono(mixToMono(buffer));
    } catch (error) {
      errors.push(errorText(error));
    }
  }
  try {
    const wav = decodeWav(bytes);
    if (wav) return resampleMono(wav);
  } catch (error) {
    errors.push(errorText(error));
  }
  try {
    const packet = demuxM4a(bytes);
    const decoded = await decodeWithAacWasm(packet);
    return resampleMono(decoded);
  } catch (error) {
    const text = errorText(error);
    if (/Apple Lossless|unsupported m4a codec|not an m4a/i.test(text)) throw new Error(text);
    errors.push(text);
  }
  if (typeof AudioDecoder === "function") {
    try {
      const packet = demuxM4a(bytes);
      const decoded = await decodeWithWebCodecs(packet);
      return resampleMono(decoded);
    } catch (error) {
      errors.push(errorText(error));
    }
  }
  const detail = errors.filter(Boolean).join(" | ") || "Decoding failed";
  throw new Error(`Decode audio: ${detail}`);
}

export function createRecordingContext(): AudioContext | null {
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  const context = new Ctor();
  void context.resume?.().catch(() => undefined);
  return context;
}

function decodeWithWebAudio(context: AudioContext, bytes: ArrayBuffer): Promise<AudioBuffer> {
  const copy = bytes.slice(0);
  return new Promise((resolve, reject) => {
    let settled = false;
    const ok = (buffer: AudioBuffer) => {
      if (settled) return;
      settled = true;
      resolve(buffer);
    };
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      reject(error instanceof Error ? error : new Error(errorText(error) || "Decoding failed"));
    };
    try {
      const result = context.decodeAudioData(copy, ok, fail);
      if (result && typeof (result as Promise<AudioBuffer>).then === "function") {
        void (result as Promise<AudioBuffer>).then(ok, fail);
      }
    } catch (error) {
      fail(error);
    }
  });
}

function mixToMono(buffer: AudioBuffer): DecodedAudio {
  const length = buffer.length;
  const channels = buffer.numberOfChannels;
  const mixed = new Float32Array(length);
  for (let channel = 0; channel < channels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) mixed[i] += data[i];
  }
  if (channels > 1) {
    for (let i = 0; i < length; i++) mixed[i] /= channels;
  }
  return { samples: mixed, sampleRate: buffer.sampleRate };
}

function resampleMono(audio: DecodedAudio, toRate = 16000): Float32Array {
  const samples = audio.samples;
  const fromRate = audio.sampleRate;
  if (fromRate === toRate) return samples;
  const outLength = Math.max(1, Math.round((samples.length * toRate) / fromRate));
  const out = new Float32Array(outLength);
  const ratio = fromRate / toRate;
  for (let i = 0; i < outLength; i++) {
    const position = i * ratio;
    const left = Math.floor(position);
    const right = Math.min(samples.length - 1, left + 1);
    const mix = position - left;
    out[i] = samples[left] * (1 - mix) + samples[right] * mix;
  }
  return out;
}

function decodeWav(bytes: ArrayBuffer): DecodedAudio | null {
  const view = new DataView(bytes);
  if (view.byteLength < 44 || readFour(view, 0) !== "RIFF" || readFour(view, 8) !== "WAVE") return null;
  let offset = 12;
  let format = 1;
  let channels = 1;
  let rate = 16000;
  let bits = 16;
  let dataStart = -1;
  let dataSize = 0;
  while (offset + 8 <= view.byteLength) {
    const type = readFour(view, offset);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (type === "fmt " && size >= 16) {
      format = view.getUint16(start, true);
      channels = view.getUint16(start + 2, true);
      rate = view.getUint32(start + 4, true);
      bits = view.getUint16(start + 14, true);
    } else if (type === "data") {
      dataStart = start;
      dataSize = size;
      break;
    }
    offset = start + size + (size % 2);
  }
  if (dataStart < 0) throw new Error("Decode audio: WAV data chunk missing");
  const bytesAvailable = Math.min(dataSize, view.byteLength - dataStart);
  const frameSize = Math.max(1, (channels * bits) / 8);
  const frames = Math.floor(bytesAvailable / frameSize);
  const mixed = new Float32Array(frames);
  if (format === 1 && bits === 16) {
    for (let frame = 0; frame < frames; frame++) {
      let sum = 0;
      for (let channel = 0; channel < channels; channel++) {
        const sample = view.getInt16(dataStart + frame * frameSize + channel * 2, true);
        sum += sample / 32768;
      }
      mixed[frame] = sum / channels;
    }
  } else if (format === 3 && bits === 32) {
    for (let frame = 0; frame < frames; frame++) {
      let sum = 0;
      for (let channel = 0; channel < channels; channel++) {
        sum += view.getFloat32(dataStart + frame * frameSize + channel * 4, true);
      }
      mixed[frame] = sum / channels;
    }
  } else {
    throw new Error(`Decode audio: WAV format ${format} at ${bits} bits is not supported`);
  }
  return { samples: mixed, sampleRate: rate };
}

interface M4aPacket {
  codec: string;
  sampleRate: number;
  channels: number;
  description: Uint8Array;
  samples: { data: Uint8Array; timestamp: number }[];
}

export function demuxM4a(bytes: ArrayBuffer): M4aPacket {
  const view = new DataView(bytes);
  const moov = findBox(view, 0, view.byteLength, "moov");
  if (!moov) throw new Error("Decode audio: not an m4a file");
  const trak = findBox(view, moov.start, moov.end, "trak");
  const mdia = trak && findBox(view, trak.start, trak.end, "mdia");
  const mdhd = mdia && findBox(view, mdia.start, mdia.end, "mdhd");
  const minf = mdia && findBox(view, mdia.start, mdia.end, "minf");
  const stbl = minf && findBox(view, minf.start, minf.end, "stbl");
  const stsd = stbl && findBox(view, stbl.start, stbl.end, "stsd");
  if (!mdhd || !stsd || !stbl) throw new Error("Decode audio: m4a is missing audio metadata");
  const version = view.getUint8(mdhd.start);
  const timescale =
    version === 1 ? view.getUint32(mdhd.start + 20) : view.getUint32(mdhd.start + 12);
  const entryCount = view.getUint32(stsd.start + 4);
  if (entryCount < 1) throw new Error("Decode audio: m4a has no sample entry");
  let entry = stsd.start + 8;
  const entryEnd = entry + view.getUint32(entry);
  const format = readFour(view, entry + 4);
  if (format === "alac") {
    throw new Error("Decode audio: this Voice Memo is Apple Lossless. Export it as AAC (.m4a) from Voice Memos and try again.");
  }
  if (format !== "mp4a") throw new Error(`Decode audio: unsupported m4a codec ${format}`);
  const sampleRate = view.getUint32(entry + 32) / 65536;
  const channels = view.getUint16(entry + 24);
  const esds = findBox(view, entry + 36, entryEnd, "esds");
  const description = esds ? decoderSpecificInfo(view, esds.start + 4, esds.end) : null;
  if (!description) throw new Error("Decode audio: AAC configuration missing");
  const stts = findBox(view, stbl.start, stbl.end, "stts");
  const stsc = findBox(view, stbl.start, stbl.end, "stsc");
  const stsz = findBox(view, stbl.start, stbl.end, "stsz");
  const stco = findBox(view, stbl.start, stbl.end, "stco") ?? findBox(view, stbl.start, stbl.end, "co64");
  if (!stts || !stsc || !stsz || !stco) throw new Error("Decode audio: m4a sample table missing");
  const sizes = readSampleSizes(view, stsz);
  const offsets = readChunkOffsets(view, stco);
  const samplesPerChunk = readSamplesPerChunk(view, stsc, offsets.length);
  const durations = readSampleDurations(view, stts, sizes.length);
  const bytesView = new Uint8Array(bytes);
  const samples: M4aPacket["samples"] = [];
  let sampleIndex = 0;
  let time = 0;
  for (let chunk = 0; chunk < offsets.length; chunk++) {
    let cursor = offsets[chunk];
    const count = samplesPerChunk[chunk] ?? samplesPerChunk[samplesPerChunk.length - 1] ?? 0;
    for (let n = 0; n < count && sampleIndex < sizes.length; n++) {
      const size = sizes[sampleIndex];
      samples.push({
        data: bytesView.slice(cursor, cursor + size),
        timestamp: Math.round((time / timescale) * 1_000_000),
      });
      cursor += size;
      time += durations[sampleIndex] ?? durations[durations.length - 1] ?? 0;
      sampleIndex++;
    }
  }
  if (samples.length === 0) throw new Error("Decode audio: m4a contained no audio frames");
  return {
    codec: "mp4a.40.2",
    sampleRate: sampleRate || 48000,
    channels: channels || 1,
    description,
    samples,
  };
}

async function decodeWithAacWasm(packet: M4aPacket): Promise<DecodedAudio> {
  const { AACDecoder } = await import("@wasm-audio-decoders/aac");
  const decoder = new AACDecoder({ audioSpecificConfig: packet.description });
  await decoder.ready;
  const decoded = await decoder.decodeFrames(packet.samples.map((sample) => sample.data));
  await decoder.flush();
  decoder.free();
  if (!decoded.channelData.length || decoded.samplesDecoded === 0) {
    const reason = decoded.errors?.map((error) => error.message).join("; ");
    throw new Error(`Decode audio: AAC decoder returned no samples${reason ? ` (${reason})` : ""}`);
  }
  const length = decoded.channelData[0].length;
  const mixed = new Float32Array(length);
  for (const channel of decoded.channelData) {
    for (let i = 0; i < length; i++) mixed[i] += channel[i] ?? 0;
  }
  if (decoded.channelData.length > 1) {
    for (let i = 0; i < length; i++) mixed[i] /= decoded.channelData.length;
  }
  return { samples: mixed, sampleRate: decoded.sampleRate || packet.sampleRate };
}

async function decodeWithWebCodecs(packet: M4aPacket): Promise<DecodedAudio> {
  const parts: Float32Array[] = [];
  let frames = 0;
  const decoder = new AudioDecoder({
    output: (data) => {
      const mono = new Float32Array(data.numberOfFrames);
      const planar = new Float32Array(data.numberOfFrames * data.numberOfChannels);
      data.copyTo(planar, { planeIndex: 0, format: "f32-planar" });
      for (let channel = 0; channel < data.numberOfChannels; channel++) {
        const offset = channel * data.numberOfFrames;
        for (let i = 0; i < data.numberOfFrames; i++) mono[i] += planar[offset + i];
      }
      if (data.numberOfChannels > 1) {
        for (let i = 0; i < mono.length; i++) mono[i] /= data.numberOfChannels;
      }
      parts.push(mono);
      frames += mono.length;
      data.close();
    },
    error: () => undefined,
  });
  const descriptions = [packet.description, packet.description.slice(0, 2)];
  let description = descriptions[0];
  let supported = false;
  for (const candidate of descriptions) {
    const support = await AudioDecoder.isConfigSupported({
      codec: packet.codec,
      sampleRate: packet.sampleRate,
      numberOfChannels: packet.channels,
      description: candidate,
    });
    if (support.supported) {
      description = candidate;
      supported = true;
      break;
    }
  }
  if (!supported) {
    throw new Error("Decode audio: this browser cannot decode AAC in the recording");
  }
  decoder.configure({
    codec: packet.codec,
    sampleRate: packet.sampleRate,
    numberOfChannels: packet.channels,
    description,
  });
  for (const sample of packet.samples) {
    decoder.decode(
      new EncodedAudioChunk({
        type: "key",
        timestamp: sample.timestamp,
        data: sample.data,
      })
    );
  }
  await decoder.flush();
  decoder.close();
  const mixed = new Float32Array(frames);
  let cursor = 0;
  for (const part of parts) {
    mixed.set(part, cursor);
    cursor += part.length;
  }
  return { samples: mixed, sampleRate: packet.sampleRate };
}

interface Box {
  start: number;
  end: number;
}

function findBox(view: DataView, start: number, end: number, type: string): Box | null {
  let offset = start;
  while (offset + 8 <= end) {
    let size = view.getUint32(offset);
    const kind = readFour(view, offset + 4);
    let header = 8;
    if (size === 1 && offset + 16 <= end) {
      size = Number(view.getBigUint64(offset + 8));
      header = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < header) break;
    const box = { start: offset + header, end: offset + size };
    if (kind === type) return box;
    offset += size;
  }
  return null;
}

function readFour(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
}

function decoderSpecificInfo(view: DataView, start: number, end: number): Uint8Array | null {
  let offset = start;
  while (offset + 2 <= end) {
    const tag = view.getUint8(offset);
    let size = 0;
    let cursor = offset + 1;
    for (let i = 0; i < 4 && cursor < end; i++) {
      const byte = view.getUint8(cursor++);
      size = (size << 7) | (byte & 0x7f);
      if ((byte & 0x80) === 0) break;
    }
    const payload = cursor;
    const next = Math.min(end, payload + size);
    if (tag === 0x05) {
      return new Uint8Array(view.buffer, view.byteOffset + payload, next - payload);
    }
    if (tag === 0x03 || tag === 0x04) {
      const nestedStart = tag === 0x03 ? payload + 3 : payload + 13;
      const found = decoderSpecificInfo(view, nestedStart, next);
      if (found) return found;
    }
    offset = next;
  }
  return null;
}

function readSampleSizes(view: DataView, box: Box): number[] {
  const constant = view.getUint32(box.start + 4);
  const count = view.getUint32(box.start + 8);
  if (constant > 0) return Array.from({ length: count }, () => constant);
  const sizes: number[] = [];
  for (let i = 0; i < count; i++) sizes.push(view.getUint32(box.start + 12 + i * 4));
  return sizes;
}

function readChunkOffsets(view: DataView, box: Box): number[] {
  const wide = readFour(view, box.start - 4) === "co64";
  const count = view.getUint32(box.start + 4);
  const offsets: number[] = [];
  for (let i = 0; i < count; i++) {
    offsets.push(
      wide ? Number(view.getBigUint64(box.start + 8 + i * 8)) : view.getUint32(box.start + 8 + i * 4)
    );
  }
  return offsets;
}

function readSamplesPerChunk(view: DataView, box: Box, chunkCount: number): number[] {
  const entries = view.getUint32(box.start + 4);
  const table: { first: number; count: number }[] = [];
  for (let i = 0; i < entries; i++) {
    const at = box.start + 8 + i * 12;
    table.push({ first: view.getUint32(at), count: view.getUint32(at + 4) });
  }
  const counts: number[] = [];
  for (let chunk = 1; chunk <= chunkCount; chunk++) {
    let count = table[0]?.count ?? 0;
    for (const entry of table) {
      if (entry.first <= chunk) count = entry.count;
    }
    counts.push(count);
  }
  return counts;
}

function readSampleDurations(view: DataView, box: Box, sampleCount: number): number[] {
  const entries = view.getUint32(box.start + 4);
  const durations: number[] = [];
  let offset = box.start + 8;
  for (let i = 0; i < entries; i++) {
    const count = view.getUint32(offset);
    const delta = view.getUint32(offset + 4);
    for (let n = 0; n < count && durations.length < sampleCount; n++) durations.push(delta);
    offset += 8;
  }
  return durations;
}

function errorText(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}
