'use client';

import React, { useId, useRef, useState } from 'react';
import { AVAILABLE_LOCAL_IMAGES } from '@/components/admin/admin-utils';

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/avif',
]);

export interface AdminImageUploaderProps {
  /** Single-image mode: currently selected image URL */
  value?: string;
  /** Single-image mode: called whenever the image URL changes (upload, preset, URL paste, or clear) */
  onChange?: (url: string) => void;
  /** Multi-image mode: allow picking/dropping multiple files at once */
  multiple?: boolean;
  /** Multi-image mode: called with all uploaded (or preset/pasted) URLs */
  onUploadMultiple?: (urls: string[]) => void;
  label?: string;
  hint?: string;
  disabled?: boolean;
  compact?: boolean;
  showPresets?: boolean;
  presetOptions?: readonly string[];
  allowClear?: boolean;
  clearLabel?: string;
  emptyPlaceholder?: string;
  previewAspect?: 'portrait' | 'landscape' | 'square';
}

function getImageSourceLabel(url: string): string {
  if (url.startsWith('/api/uploads/')) return 'Uploaded from computer';
  if (url.startsWith('/images/')) return 'Local preset';
  if (/^https?:\/\//i.test(url)) return 'External URL';
  return 'Custom path';
}

export function AdminImageUploader({
  value = '',
  onChange,
  multiple = false,
  onUploadMultiple,
  label,
  hint = 'PNG, JPG, WebP, GIF, or AVIF · Max 8 MB',
  disabled = false,
  compact = false,
  showPresets = true,
  presetOptions = AVAILABLE_LOCAL_IMAGES,
  allowClear = false,
  clearLabel = 'Clear image',
  emptyPlaceholder,
  previewAspect = 'landscape',
}: AdminImageUploaderProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showFallback, setShowFallback] = useState(false);
  const [pendingUrl, setPendingUrl] = useState('');

  const handleFiles = async (fileList: FileList | File[]) => {
    if (disabled || uploading) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const toUpload = multiple ? files : [files[0]];

    for (const file of toUpload) {
      if (file.size > MAX_UPLOAD_BYTES) {
        setError(`"${file.name}" is larger than 8 MB. Please choose a smaller image.`);
        return;
      }
      const mime = (file.type || '').toLowerCase();
      if (mime && !ALLOWED_MIME_TYPES.has(mime)) {
        setError(
          `"${file.name}" (${mime}) is not supported. Please upload a PNG, JPG, WebP, GIF, or AVIF image.`
        );
        return;
      }
    }

    setError(null);
    setUploading(true);

    try {
      const formData = new FormData();
      if (multiple) {
        for (const file of toUpload) {
          formData.append('files', file);
        }
      } else {
        formData.append('file', toUpload[0]);
      }

      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Upload failed. Please try again.');
        return;
      }

      const uploadedUrls: string[] = Array.isArray(data.urls)
        ? data.urls
        : typeof data.url === 'string'
        ? [data.url]
        : [];

      if (uploadedUrls.length === 0) {
        setError('Server did not return an uploaded image URL.');
        return;
      }

      if (multiple) {
        onUploadMultiple?.(uploadedUrls);
        if (!onUploadMultiple && onChange) {
          onChange(uploadedUrls[0]);
        }
      } else {
        onChange?.(uploadedUrls[0]);
      }
    } catch {
      setError('Network error while uploading image. Please check your connection.');
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void handleFiles(e.target.files);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !uploading) {
      setDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    if (disabled || uploading) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFiles(e.dataTransfer.files);
    }
  };

  const openFilePicker = () => {
    if (disabled || uploading) return;
    inputRef.current?.click();
  };

  const handleAddCustomUrl = () => {
    const trimmed = pendingUrl.trim();
    if (!trimmed) return;
    setError(null);
    if (multiple) {
      onUploadMultiple?.([trimmed]);
      setPendingUrl('');
    } else {
      onChange?.(trimmed);
    }
  };

  const hasSinglePreview = !multiple && Boolean(value?.trim());
  const aspectClass =
    previewAspect === 'portrait'
      ? 'is-portrait'
      : previewAspect === 'square'
      ? 'is-square'
      : 'is-landscape';

  return (
    <div className={`admin-upload-wrap ${compact ? 'is-compact' : ''}`}>
      {label && (
        <label className="form-label" htmlFor={inputId}>
          {label}
        </label>
      )}

      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        multiple={multiple}
        disabled={disabled || uploading}
        onChange={handleInputChange}
        className="admin-upload-input-hidden"
      />

      <div
        className={[
          'admin-upload-dropzone',
          dragging ? 'is-dragging' : '',
          uploading ? 'is-uploading' : '',
          disabled ? 'is-disabled' : '',
          compact ? 'is-compact' : '',
          hasSinglePreview ? 'has-preview' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onDragEnter={handleDragOver}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={hasSinglePreview ? undefined : openFilePicker}
        role={hasSinglePreview ? undefined : 'button'}
        tabIndex={hasSinglePreview || disabled ? -1 : 0}
        onKeyDown={(e) => {
          if (!hasSinglePreview && !disabled && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            openFilePicker();
          }
        }}
      >
        {uploading ? (
          <div className="admin-upload-status">
            <span className="admin-upload-spinner" aria-hidden="true" />
            <div>
              <div className="admin-upload-primary">
                {multiple ? 'Uploading photos...' : 'Uploading photo...'}
              </div>
              <div className="admin-upload-hint">Validating image and saving to server</div>
            </div>
          </div>
        ) : hasSinglePreview ? (
          <div className="admin-upload-preview-row">
            <div className={`admin-upload-thumb-frame ${aspectClass}`}>
              <img
                src={value}
                alt={label || 'Selected image preview'}
                className="admin-upload-thumb"
              />
            </div>
            <div className="admin-upload-preview-meta">
              <div className="admin-upload-source-badge">{getImageSourceLabel(value)}</div>
              <div className="admin-upload-url-text" title={value}>
                {value}
              </div>
              <div className="admin-upload-hint">Drag &amp; drop a new photo here to replace</div>
              {!disabled && (
                <div className="admin-upload-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={openFilePicker}
                  >
                    Upload New Photo
                  </button>
                  {allowClear && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onChange?.('')}
                    >
                      {clearLabel}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="admin-upload-empty">
            <svg
              className="admin-upload-icon"
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            <div className="admin-upload-copy">
              <div className="admin-upload-primary">
                {multiple
                  ? 'Click to upload or drag & drop product photos'
                  : 'Click to upload or drag & drop an image'}
              </div>
              <div className="admin-upload-hint">
                {emptyPlaceholder ? `${emptyPlaceholder} · ${hint}` : hint}
              </div>
            </div>
            {!disabled && (
              <span className="btn btn-secondary btn-sm admin-upload-cta-pill">
                {multiple ? 'Choose Files' : 'Choose File'}
              </span>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="admin-upload-error" role="alert">
          {error}
        </div>
      )}

      {showPresets && !disabled && (
        <div className="admin-upload-fallback">
          <button
            type="button"
            className="admin-upload-fallback-toggle"
            onClick={() => setShowFallback((prev) => !prev)}
            aria-expanded={showFallback}
          >
            <span>Or choose local preset / paste URL</span>
            <span aria-hidden="true">{showFallback ? '▴' : '▾'}</span>
          </button>

          {showFallback && (
            <div className="admin-upload-fallback-panel">
              <div className="admin-upload-fallback-row">
                <label className="admin-upload-mini-label">Local Preset Library</label>
                <select
                  className="form-select"
                  value={
                    !multiple && presetOptions.includes(value) ? value : ''
                  }
                  onChange={(e) => {
                    const selected = e.target.value;
                    if (!selected) {
                      if (!multiple && allowClear) onChange?.('');
                      return;
                    }
                    setError(null);
                    if (multiple) {
                      onUploadMultiple?.([selected]);
                    } else {
                      onChange?.(selected);
                    }
                  }}
                >
                  <option value="">
                    {multiple
                      ? '— Select a local preset to add —'
                      : allowClear
                      ? `— ${clearLabel} —`
                      : '— Choose a local preset —'}
                  </option>
                  {presetOptions.map((imgPath) => (
                    <option key={imgPath} value={imgPath}>
                      {imgPath}
                    </option>
                  ))}
                </select>
              </div>

              <div className="admin-upload-fallback-row">
                <label className="admin-upload-mini-label">
                  {multiple ? 'Add Image by URL' : 'Direct Image URL'}
                </label>
                {multiple ? (
                  <div className="admin-upload-url-input-group">
                    <input
                      type="text"
                      className="form-input"
                      value={pendingUrl}
                      onChange={(e) => setPendingUrl(e.target.value)}
                      placeholder="/api/uploads/... or /images/... or https://..."
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomUrl();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleAddCustomUrl}
                      disabled={!pendingUrl.trim()}
                    >
                      Add URL
                    </button>
                  </div>
                ) : (
                  <input
                    type="text"
                    className="form-input"
                    value={value}
                    onChange={(e) => {
                      setError(null);
                      onChange?.(e.target.value);
                    }}
                    placeholder="/api/uploads/... or /images/hero-winter.webp or https://..."
                  />
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default AdminImageUploader;
