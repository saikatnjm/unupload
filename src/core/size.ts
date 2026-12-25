// The "Size" menu (SizePick.astro): '' = no exact size, a number of bytes, or a custom KB/MB value.
export function sizePick(root: ParentNode) {
  const sel = root.querySelector<HTMLSelectElement>('[data-size]')!, custom = root.querySelector<HTMLElement>('[data-custom]')!;
  const num = custom.querySelector('input')!, unit = custom.querySelector('select')!;
  const sync = () => (custom.hidden = sel.value !== 'custom');
  sel.addEventListener('change', () => { sync(); if (!custom.hidden) num.focus(); }); sync();
  return {
    /** Size limit in bytes, or null for "no exact size". 1 KB counts as 1,000 bytes, so the file also passes sites that count 1,024. */
    bytes(): number | null {
      if (sel.value !== 'custom') return Number(sel.value) || null;
      // "1,500" is one thousand five hundred, "37,5" is thirty-seven and a half. Bengali digits work too.
      const t = num.value.trim().replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x9e6));
      const v = Math.floor(Number(/^[1-9]\d{0,2}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.')) * Number(unit.value));
      if (!(v >= 1000)) throw new Error('BAD_SIZE');
      return v;
    },
    raw: () => sel.value,
  };
}
