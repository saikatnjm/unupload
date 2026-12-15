// Everything that ships to the browser or is downloaded by it. Check the LICENSE file before adding anything.
export const LICENSES: { name: string; use: string; license: string; url: string }[] = [
  { name: 'Whisper (OpenAI)', use: 'Speech recognition model weights', license: 'MIT', url: 'https://github.com/openai/whisper' },
  { name: 'onnx-community/whisper-* (ONNX conversions)', use: 'Browser-ready Whisper files', license: 'Apache-2.0', url: 'https://huggingface.co/onnx-community/whisper-base' },
  { name: 'Spleeter (Deezer)', use: 'Vocal remover model weights (2 stems)', license: 'MIT (code and pre-trained models, per Deezer’s JOSS paper)', url: 'https://github.com/deezer/spleeter' },
  { name: 'sherpa-onnx Spleeter export', use: 'Script that converts Spleeter to ONNX', license: 'Apache-2.0', url: 'https://github.com/k2-fsa/sherpa-onnx/tree/master/scripts/spleeter' },
  { name: 'MODNet', use: 'Background remover model (portrait matting)', license: 'Apache-2.0 (code and models)', url: 'https://github.com/ZHKKKe/MODNet' },
  { name: 'Xenova/modnet (ONNX conversion)', use: 'Browser-ready MODNet files', license: 'Apache-2.0', url: 'https://huggingface.co/Xenova/modnet' },
  { name: 'Transformers.js', use: 'Runs AI models in the browser', license: 'Apache-2.0', url: 'https://github.com/huggingface/transformers.js' },
  { name: '@huggingface/tokenizers', use: 'Text tokenizer', license: 'Apache-2.0', url: 'https://github.com/huggingface/tokenizers.js' },
  { name: '@huggingface/jinja', use: 'Template engine', license: 'MIT', url: 'https://github.com/huggingface/huggingface.js' },
  { name: 'ONNX Runtime Web', use: 'AI inference engine (WebGPU and WebAssembly)', license: 'MIT', url: 'https://github.com/microsoft/onnxruntime' },
  { name: 'Mediabunny', use: 'Reads, decodes and writes audio and video files', license: 'MPL-2.0 (unmodified; source at the link)', url: 'https://github.com/Vanilagy/mediabunny' },
  { name: 'FlatBuffers', use: 'Used by ONNX Runtime', license: 'Apache-2.0', url: 'https://github.com/google/flatbuffers' },
  { name: 'Long.js', use: 'Used by ONNX Runtime', license: 'Apache-2.0', url: 'https://github.com/dcodeIO/long.js' },
  { name: 'protobuf.js', use: 'Used by ONNX Runtime', license: 'BSD-3-Clause', url: 'https://github.com/protobufjs/protobuf.js' },
  { name: 'guid-typescript', use: 'Used by ONNX Runtime', license: 'ISC', url: 'https://github.com/NicolasDeveloper/guid-typescript' },
  { name: 'Astro', use: 'Builds this website (not shipped)', license: 'MIT', url: 'https://github.com/withastro/astro' },
];
