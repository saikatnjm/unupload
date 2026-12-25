import { multiShell, jobRunner } from '../core/multi';
import { isPdf } from '../core/kind';
import type { InMsg, OutMsg } from '../workers/pdf.worker';

const job = jobRunner<InMsg, Extract<OutMsg, { type: 'done' }>>(() => new Worker(new URL('../workers/pdf.worker.ts', import.meta.url), { type: 'module' }));

multiShell({
  accepts: isPdf, wrong: 'isn’t a PDF', cancel: job.stop, min: 2,
  async all(files, c) {
    c.status('Merging');
    const r = await job.run({ type: 'merge', files }, c);
    return { blob: r.blob, name: 'merged.pdf', note: `${r.pages} pages${r.signed ? ' · digital signatures are no longer valid in the merged file' : ''}` };
  },
});
