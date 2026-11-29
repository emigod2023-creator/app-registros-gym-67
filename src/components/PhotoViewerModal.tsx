import React from 'react';
import { Trash2, Upload, X } from 'lucide-react';

interface PhotoViewerModalProps {
  open: boolean;
  photoUrl?: string;
  title: string;
  onClose: () => void;
  onReplacePhoto?: (file: File) => void;
  onDeletePhoto?: () => void;
}

export const PhotoViewerModal: React.FC<PhotoViewerModalProps> = ({
  open,
  photoUrl,
  title,
  onClose,
  onReplacePhoto,
  onDeletePhoto,
}) => {
  if (!open || !photoUrl) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Fotografía de ${title}`}
    >
      <div className="w-full max-w-2xl rounded-2xl bg-[#1B1B1B] border border-neutral-800 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-neutral-800">
          <h3 className="text-base font-semibold text-[#F5F5F5] truncate">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar vista de fotografía"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-400 hover:text-white hover:bg-[#242424] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-black flex items-center justify-center max-h-[70vh] overflow-hidden p-2">
          <img
            src={photoUrl}
            alt={`Fotografía de ${title}`}
            className="max-h-[65vh] w-auto object-contain rounded-xl"
          />
        </div>

        {(onReplacePhoto || onDeletePhoto) && (
          <div className="flex flex-wrap items-center justify-end gap-3 px-5 py-3.5 border-t border-neutral-800 bg-[#1B1B1B]">
            {onReplacePhoto && (
              <label className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium bg-[#242424] text-[#F5F5F5] hover:bg-[#2F2F2F] cursor-pointer inline-flex items-center gap-2 transition-colors">
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>Cambiar foto</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onReplacePhoto(file);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
            {onDeletePhoto && (
              <button
                type="button"
                onClick={onDeletePhoto}
                className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium bg-red-600/20 text-red-400 hover:bg-red-600/30 inline-flex items-center gap-2 transition-colors"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Eliminar foto</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
