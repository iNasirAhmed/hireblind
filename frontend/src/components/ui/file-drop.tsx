import { useRef, useState, type DragEvent } from 'react';
import { CircleAlert, FileText, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const formatSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`);

/**
 * A place to drop or choose one file. The same rules the server applies (type and size) are
 * checked here first, so a wrong file is refused before anything is uploaded.
 */
export function FileDrop({
  id,
  file,
  onChange,
  extensions,
  maxBytes,
  description,
  error,
}: {
  id: string;
  file: File | null;
  onChange: (file: File | null) => void;
  /** Allowed extensions, lower case, with the dot: ['.pdf', '.docx']. */
  extensions: string[];
  maxBytes: number;
  /** What to upload, in a few words. */
  description: string;
  /** A problem reported from outside, such as "a resume is required". */
  error?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState('');
  const message = problem || error;

  const take = (candidate?: File | null) => {
    if (!candidate) return;
    const name = candidate.name.toLowerCase();
    if (!extensions.some((extension) => name.endsWith(extension))) {
      setProblem(`That file type is not accepted. Use ${extensions.map((e) => e.slice(1).toUpperCase()).join(' or ')}.`);
      return;
    }
    if (candidate.size > maxBytes) {
      setProblem(`That file is ${formatSize(candidate.size)}. The limit is ${formatSize(maxBytes)}.`);
      return;
    }
    setProblem('');
    onChange(candidate);
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    take(event.dataTransfer.files[0]);
  };

  return (
    <div>
      <input
        ref={input}
        id={id}
        type="file"
        accept={extensions.join(',')}
        className="sr-only"
        aria-invalid={message ? true : undefined}
        onChange={(event) => { take(event.target.files?.[0]); event.target.value = ''; }}
      />
      {file ? (
        <div className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3">
          <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{file.name}</p>
            <p className="tabular text-xs text-muted-foreground">{formatSize(file.size)}</p>
          </div>
          <button type="button" onClick={() => onChange(null)} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Remove ${file.name}`}>
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(event) => { event.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
          className={cn(
            'flex w-full flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center transition-colors',
            over ? 'border-foreground bg-background' : message ? 'border-danger' : 'border-input hover:border-foreground/40 hover:bg-background',
          )}
        >
          <Upload className="size-5 text-muted-foreground" aria-hidden />
          <span className="text-sm"><span className="font-medium">Choose a file</span> or drop it here</span>
          <span className="text-xs text-muted-foreground">{description}</span>
        </button>
      )}
      {message && <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-danger"><CircleAlert className="size-3.5 shrink-0" aria-hidden />{message}</p>}
    </div>
  );
}
