import { multiShell, jobRunner } from '../core/multi';
import { sizePick } from '../core/size';
import { baseName } from '../core/download';
import { isImage } from '../core/kind';
import type { InMsg, OutMsg, Kind } from '../workers/image.worker';

const root = document.querySelector<HTMLElement>('[data-tool]')!;
const size = sizePick(root), fmt = root.querySelector<HTMLSelectElement>('[data-fmt]')!;
const job = jobRunner<InMsg, Extract<OutMsg, { type: 'done' }>>(() => new Worker(new URL('../workers/image.worker.ts', import.meta.url), { type: 'module' }));

multiShell({
  accepts: isImage, wrong: 'isn’t a photo', cancel: job.stop, zip: 'compressed photos.zip',
  check: () => { size.bytes(); },
  async each(file, c) {
    c.status('Compressing');
    const limit = size.bytes(), r = await job.run({ type: 'compress', file, to: (fmt.value || null) as Kind | null, limit }, c);
    if (r.kept) return { blob: r.blob, name: file.name, note: limit ? 'already small enough, left as it is' : 'already well compressed, left as it is', thumb: r.thumb };
    const notes = [r.width === r.from[0] ? `${r.width} × ${r.height}` : `resized from ${r.from.join(' × ')} to ${r.width} × ${r.height}`];
    if (r.whitened) notes.push('transparent parts are now white');
    if (r.fell) notes.push(`your browser can’t write WebP, so this is ${r.ext === 'png' ? 'a PNG' : 'a JPG'}`);
    if (r.blob.size >= file.size) notes.push(`larger than the original, because ${r.ext.toUpperCase()} needs more space for this photo`);
    return { blob: r.blob, warn: !limit && r.blob.size >= file.size, name: `${baseName(file)} (compressed).${r.ext}`, note: notes.join(' · '), thumb: r.thumb };
  },
});
