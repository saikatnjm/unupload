export type Group = 'media' | 'images' | 'pdf';
/** Home page sections and header links. Also used by the pages under /dev/, so keep this file free of imports. */
export const GROUPS: { id: Group; name: string }[] = [
  { id: 'media', name: 'Video and audio' }, { id: 'images', name: 'Photos' }, { id: 'pdf', name: 'PDF' },
];
