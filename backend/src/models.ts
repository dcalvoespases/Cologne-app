// Free, open source recognition models. They run on our own server; no photo ever leaves it.
// Each one downloads once into DATA_DIR and is checked against its known fingerprint.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const HF = 'https://huggingface.co';
export const MODELS = {
  // PaddleOCR v6 small (Apache-2.0): finds and reads text in photos, not just on scanned paper.
  textFinder: { url: `${HF}/snowfluke/ppu-paddle-ocr-models/resolve/b703cc4d45acb2fd6efa0f1de1abc2c6d2938730/detection/ort/PP-OCRv6_small_det.ort`, sha256: 'c21be8d8268f0f45e2693b1d52432a290a56d008f6c1ff28b4baa7c35bab250e' },
  textReader: { url: `${HF}/snowfluke/ppu-paddle-ocr-models/resolve/b703cc4d45acb2fd6efa0f1de1abc2c6d2938730/recognition/ort/PP-OCRv6_small_rec.ort`, sha256: '40bccd9fa3ae2d14d724bf9d020c8f0edfc801489477b92f7449162a538366df' },
  letters: { url: `${HF}/snowfluke/ppu-paddle-ocr-models/resolve/b703cc4d45acb2fd6efa0f1de1abc2c6d2938730/recognition/ppocrv6_dict.txt`, sha256: '41557512862dfe31970cf22407742b629725461dd84c0d8771bde9c87c2202c8' },
  // SigLIP (Apache-2.0): turns a picture into numbers, so similar looking bottles end up close together.
  looks: { url: `${HF}/Xenova/siglip-base-patch16-224/resolve/4649052661e53c7000355844105f8a1792088239/onnx/vision_model_quantized.onnx`, sha256: 'ef14a954f3d57e1806666432bd9785004c1dc27100aa260eee0cb0f10a5de058' },
};

export async function modelFile(name: keyof typeof MODELS, dataDir: string): Promise<Buffer> {
  const { url, sha256 } = MODELS[name];
  const dir = join(dataDir, 'models');
  const file = join(dir, url.split('/').at(-1)!);
  const good = (b: Buffer) => createHash('sha256').update(b).digest('hex') === sha256;
  const kept = await readFile(file).catch(() => null);
  if (kept && good(kept)) return kept;
  const res = await fetch(url, { signal: AbortSignal.timeout(5 * 60 * 1000) });
  if (!res.ok) throw new Error(`model ${name}: ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (!good(bytes)) throw new Error(`model ${name}: unexpected file`);
  await mkdir(dir, { recursive: true });
  await writeFile(`${file}.part`, bytes);
  await rename(`${file}.part`, file);
  return bytes;
}
