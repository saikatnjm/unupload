import { multiShell, jobRunner } from '../core/multi';
import { baseName } from '../core/download';
import { isImage } from '../core/kind';
import type { InMsg, OutMsg, Kind } from '../workers/image.worker';

const root = document.querySelector<HTMLElement>('[data-tool]')!, fmt = root.querySelector<HTMLSelectElement>('[data-fmt]');
const job = jobRunner<InMsg, Extract<OutMsg, { type: 'done' }>>(() => new Worker(new URL('../workers/image.worker.ts', import.meta.url), { type: 'module' }));

multiShell({
  accepts: isImage, wrong: 'isn’t a photo', cancel: job.stop, zip: 'converted photos.zip',
  async each(file, c) {
    c.status('Converting');
    const r = await job.run({ type: 'convert', file, to: (fmt?.value ?? root.dataset.to) as Kind }, c);
    const notes = [r.width === r.from[0] ? `${r.width} × ${r.height}` : `too large for this device, resized from ${r.from.join(' × ')} to ${r.width} × ${r.height}`];
    if (r.whitened) notes.push('transparent parts are now white');
    if (r.firstFrame) notes.push('animated picture: only the first frame is kept');
    return { blob: r.blob, name: `${baseName(file)}.${r.ext}`, note: notes.join(' · '), thumb: r.thumb };
  },
});
