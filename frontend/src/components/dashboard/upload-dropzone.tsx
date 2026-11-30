'use client';

import { uploadDocuments } from '@/lib/documents-api';
import { formatBytes } from '@/lib/formatters';
import { UploadResponse } from '@/types/document';
import { FileUp, Loader2, UploadCloud, X } from 'lucide-react';
import { ChangeEvent, DragEvent, useRef, useState } from 'react';

interface UploadDropzoneProps {
  onUploadComplete: () => void;
}

const ACCEPTED_EXTENSIONS = '.pdf,.jpg,.jpeg,.png,.tiff,.tif,.xlsx,.xls,.csv';

export function UploadDropzone({ onUploadComplete }: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<UploadResponse | null>(null);

  const addFiles = (incoming: FileList | null) => {
    if (!incoming) {
      return;
    }
    setErrorMessage(null);
    setSelectedFiles((prev) => [...prev, ...Array.from(incoming)]);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    addFiles(event.target.files);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    addFiles(event.dataTransfer.files);
  };

  const removeFileAt = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0) {
      return;
    }
    setIsUploading(true);
    setErrorMessage(null);
    setLastResult(null);

    try {
      const response = await uploadDocuments(selectedFiles);
      setLastResult(response);
      setSelectedFiles([]);
      onUploadComplete();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to upload documents.',
      );
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Upload Business Documents
          </h2>
          <p className="text-sm text-slate-500">
            Supports PDF, JPG, PNG, TIFF, XLSX, XLS, and CSV (including multi-page scans).
          </p>
        </div>
        {selectedFiles.length > 0 && (
          <button
            type="button"
            onClick={handleUpload}
            disabled={isUploading}
            className="mt-3 inline-flex min-w-[168px] items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-teal-800 disabled:opacity-60 sm:mt-0"
          >
            {isUploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <FileUp className="h-4 w-4" />
                Process {selectedFiles.length} File{selectedFiles.length > 1 ? 's' : ''}
              </>
            )}
          </button>
        )}
      </div>

      <div
        role="button"
        tabIndex={isUploading ? -1 : 0}
        aria-disabled={isUploading}
        onDragOver={(e) => {
          if (isUploading) {
            return;
          }
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          if (isUploading) {
            e.preventDefault();
            return;
          }
          handleDrop(e);
        }}
        onClick={() => {
          if (!isUploading) {
            inputRef.current?.click();
          }
        }}
        onKeyDown={(e) => {
          if (!isUploading && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${
          isUploading
            ? 'border-slate-200 bg-slate-100/70 opacity-60'
            : isDragging
              ? 'border-teal-600 bg-teal-50/70'
              : 'border-slate-300 bg-slate-50/60 hover:border-teal-500 hover:bg-teal-50/30'
        }`}
      >
        <UploadCloud className="h-8 w-8 text-teal-700" />
        <p className="mt-2 text-sm font-medium text-slate-800">
          Drag and drop invoices, receipts, or spreadsheets here, or click to browse
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Up to 20 files per batch (200 MB max per file)
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED_EXTENSIONS}
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {selectedFiles.length > 0 && (
        <ul className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/50">
          {selectedFiles.map((file, idx) => (
            <li
              key={`${file.name}-${idx}`}
              className="flex items-center justify-between px-3.5 py-2 text-sm"
            >
              <div className="min-w-0 truncate">
                <span className="font-medium text-slate-800">{file.name}</span>
                <span className="ml-2 text-xs text-slate-500">
                  {formatBytes(file.size)}
                </span>
              </div>
              <button
                type="button"
                aria-label={`Remove ${file.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  removeFileAt(idx);
                }}
                className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {errorMessage && (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {errorMessage}
        </div>
      )}

      {lastResult && (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          Queued {lastResult.acceptedCount} document(s) for background extraction and validation.
          {lastResult.rejectedCount > 0 && (
            <span className="ml-1 font-medium text-amber-800">
              ({lastResult.rejectedCount} rejected:{' '}
              {lastResult.rejected.map((r) => `${r.filename}: ${r.reason}`).join('; ')})
            </span>
          )}
        </div>
      )}
    </section>
  );
}
