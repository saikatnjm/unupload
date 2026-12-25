// File picker + drag and drop on one element. Calls onFiles with what was chosen (one file unless `multiple`).
export function dropzone(el: HTMLElement, accept: string, onFiles: (f: File[]) => void, multiple = false) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.multiple = multiple;
  input.hidden = true;
  el.append(input);
  const pick = () => input.click();
  el.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('a,button:not([data-pick])')) pick(); });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
  input.addEventListener('change', () => { const fs = [...(input.files ?? [])]; input.value = ''; if (fs.length) onFiles(fs); });
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('over'); });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('over');
    const fs = [...(e.dataTransfer?.files ?? [])];
    if (fs.length) onFiles(multiple ? fs : fs.slice(0, 1));
  });
}
