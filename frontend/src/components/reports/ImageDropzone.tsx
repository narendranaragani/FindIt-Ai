import { useCallback, useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2, UploadCloud } from 'lucide-react';
import { uploadsApi } from '../../api/uploads.api';
import type { UploadedImage } from '../../types/api';
import { cn } from '../../utils/cn';
import { errorMessage } from '../../utils/errors';
import { formatBytes } from '../../utils/format';
import { Button } from '../common/ui';

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

interface Props {
  purpose: 'lost-item' | 'found-item';
  value: UploadedImage | null;
  onChange: (image: UploadedImage | null) => void;
  disabled?: boolean;
}

/** Drag-and-drop image picker that uploads immediately through the backend and reports progress. */
export function ImageDropzone({ purpose, value, onChange, disabled }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const choose = useCallback(
    async (selected: File | undefined) => {
      if (!selected) return;
      setError(null);
      if (!TYPES.includes(selected.type)) return setError('Only JPEG, PNG or WebP images are supported.');
      if (selected.size > MAX_BYTES) return setError(`That image is ${formatBytes(selected.size)}. The limit is 5 MB.`);

      if (value) void uploadsApi.deleteImage(value.storagePath).catch(() => undefined);
      onChange(null);
      setFile(selected);
      setPreview(URL.createObjectURL(selected));
      setProgress(0);
      try {
        onChange(await uploadsApi.uploadImage(selected, purpose, setProgress));
      } catch (e) {
        setError(errorMessage(e));
        setPreview(null);
        setFile(null);
      } finally {
        setProgress(null);
      }
    },
    [onChange, purpose, value]
  );

  const remove = () => {
    if (value) void uploadsApi.deleteImage(value.storagePath).catch(() => undefined);
    onChange(null);
    setPreview(null);
    setFile(null);
    setError(null);
    if (input.current) input.current.value = '';
  };

  const uploading = progress !== null;

  return (
    <div>
      <input ref={input} type="file" accept={TYPES.join(',')} className="sr-only" id="image-input" disabled={disabled || uploading} onChange={(e) => void choose(e.target.files?.[0])} />
      {preview ? (
        <div className="flex flex-col gap-4 rounded-xl border border-ink-200 bg-surface p-3 sm:flex-row sm:items-center">
          <img src={preview} alt="Selected item preview" className="h-40 w-full rounded-lg object-cover sm:size-28" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink-900">{file?.name}</p>
            <p className="text-xs text-ink-500">{file ? formatBytes(file.size) : ''}</p>
            {uploading ? (
              <div className="mt-3" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress ?? 0} aria-label="Upload progress">
                <div className="h-2 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${progress}%` }} /></div>
                <p className="mt-1 text-xs text-ink-500">Uploading… {progress}%</p>
              </div>
            ) : value ? (
              <p className="mt-3 text-xs font-medium text-emerald-700">Uploaded securely</p>
            ) : null}
          </div>
          <Button variant="secondary" size="sm" onClick={remove} disabled={uploading || Boolean(disabled)} icon={<Trash2 className="size-4" aria-hidden />}>Remove</Button>
        </div>
      ) : (
        <label
          htmlFor="image-input"
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); if (!disabled) void choose(e.dataTransfer.files[0]); }}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors focus-within:outline-2',
            dragging ? 'border-brand-500 bg-brand-50' : 'border-ink-300 bg-surface hover:border-brand-400 hover:bg-brand-50/40'
          )}
        >
          <span className="mb-3 grid size-11 place-items-center rounded-full bg-brand-50 text-brand-700">{dragging ? <UploadCloud className="size-5" aria-hidden /> : <ImagePlus className="size-5" aria-hidden />}</span>
          <span className="text-sm font-medium text-ink-900">Drag a photo here or <span className="text-brand-700 underline">browse</span></span>
          <span className="mt-1 text-xs text-ink-500">JPEG, PNG or WebP · up to 5 MB</span>
        </label>
      )}
      {error && <p role="alert" className="mt-2 text-sm font-medium text-red-600">{error}</p>}
    </div>
  );
}
