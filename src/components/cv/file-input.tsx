import type { Ref } from 'react';

interface CvFileInputProps {
  ref: Ref<HTMLInputElement>;
  label: string;
  onFile: (file: File) => void;
}

/** Caché : un bouton visible l'ouvre. */
export function CvFileInput({ ref, label, onFile }: CvFileInputProps) {
  return (
    <input
      ref={ref} type="file" accept=".pdf,.docx" aria-label={label} className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) onFile(file);
        e.target.value = '';
      }}
    />
  );
}
