import { multiShell, jobRunner } from '../core/multi';
import { sizePick } from '../core/size';
import { baseName } from '../core/download';
import { fmtSize } from '../core/eta';
import { isPdf } from '../core/kind';
import type { InMsg, OutMsg } from '../workers/pdf.worker';

const size = sizePick(document.querySelector<HTMLElement>('[data-tool]')!);
const job = jobRunner<InMsg, Extract<OutMsg, { type: 'done' }>>(() => new Worker(new URL('../workers/pdf.worker.ts', import.meta.url), { type: 'module' }));

multiShell({
  accepts: isPdf, wrong: 'isn’t a PDF', cancel: job.stop, zip: 'compressed PDFs.zip',
  check: () => { size.bytes(); },
  async each(file, c) {
    c.status('Compressing');
    const limit = size.bytes(), r = await job.run({ type: 'compress', file, level: size.raw() === 'small' ? 6 : 3, limit }, c);
    if (r.missed) {
      return {
        blob: r.blob, name: r.kept ? file.name : `${baseName(file)} (compressed).pdf`, warn: true,
        note: `couldn’t get under ${fmtSize(limit!)}: ${r.pictures ? 'this is as small as the pictures can go' : 'there are no pictures in it this tool can shrink'}${r.signed ? ' · the digital signature is no longer valid' : ''}`,
      };
    }
    if (r.kept) return { blob: r.blob, name: file.name, note: limit ? 'already small enough, left as it is' : 'already well compressed, left as it is' };
    const notes = [r.pictures ? `${r.pictures} picture${r.pictures > 1 ? 's' : ''} made smaller` : 'no quality lost'];
    if (r.signed) notes.push('the digital signature is no longer valid');
    return { blob: r.blob, name: `${baseName(file)} (compressed).pdf`, note: notes.join(' · ') };
  },
});
