// What a picked file is, from its type or its name (HEIC and MKV often come without a type).
const ext = (f: File) => f.name.split('.').pop()!.toLowerCase();
const has = (f: File, list: string) => list.split(' ').includes(ext(f));
export const isHeic = (f: File) => /hei[cf]/.test(f.type) || has(f, 'heic heif');
export const isImage = (f: File) => (f.type.startsWith('image/') && f.type !== 'image/svg+xml') || (!f.type && has(f, 'heic heif jpg jpeg png webp avif gif bmp'));
export const isPdf = (f: File) => f.type === 'application/pdf' || has(f, 'pdf');
export const isVideo = (f: File) => f.type.startsWith('video/') || has(f, 'mkv mov mp4 webm');
export const isAudio = (f: File) => f.type.startsWith('audio/') || has(f, 'mp3 wav m4a flac ogg opus aac');
