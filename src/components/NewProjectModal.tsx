import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ProjectCategory } from '../types/office';

interface NewProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    category: ProjectCategory;
    price: number;
    targetSales: number;
    priority: 'Tinggi' | 'Normal';
  }) => void;
}

const CATEGORIES: ProjectCategory[] = [
  'E-Book',
  'Template Notion',
  'Kelas Mini',
  'Preset & Aset',
  'Bundle Digital',
];

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ProjectCategory>('E-Book');
  const [price, setPrice] = useState('149000');
  const [targetSales, setTargetSales] = useState('150');
  const [priority, setPriority] = useState<'Tinggi' | 'Normal'>('Tinggi');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const numericPrice = Number(price);
    const numericTarget = Number(targetSales);

    if (cleanTitle.length < 3) {
      setError('Nama produk digital wajib diisi minimal 3 karakter.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 10000) {
      setError('Harga jual minimal Rp 10.000.');
      return;
    }
    if (!Number.isFinite(numericTarget) || numericTarget < 10) {
      setError('Target penjualan minimal 10 unit.');
      return;
    }

    setError(null);
    onSubmit({
      title: cleanTitle,
      category,
      price: numericPrice,
      targetSales: numericTarget,
      priority,
    });
    setTitle('');
    setPrice('149000');
    setTargetSales('150');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-project-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="new-project-modal-title" className="text-base font-bold text-slate-900">
              Luncurkan Proyek Produk Digital Lynk.id
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Keempat divisi AI akan langsung berkolaborasi dari kurasi hingga dukungan pembeli.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela proyek baru"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4 p-6" noValidate>
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="project-title" className="block text-xs font-semibold text-slate-700">
              Nama Produk Digital
            </label>
            <input
              id="project-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: E-Book Panduan AI Freelancer 2026"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="project-category"
                className="block text-xs font-semibold text-slate-700"
              >
                Kategori Lynk.id
              </label>
              <select
                id="project-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ProjectCategory)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="project-priority"
                className="block text-xs font-semibold text-slate-700"
              >
                Prioritas Eksekusi
              </label>
              <select
                id="project-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'Tinggi' | 'Normal')}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              >
                <option value="Tinggi">Tinggi</option>
                <option value="Normal">Normal</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="project-price" className="block text-xs font-semibold text-slate-700">
                Harga Jual (Rp)
              </label>
              <input
                id="project-price"
                type="number"
                min={10000}
                step={1000}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div>
              <label
                htmlFor="project-target"
                className="block text-xs font-semibold text-slate-700"
              >
                Target Penjualan (Unit)
              </label>
              <input
                id="project-target"
                type="number"
                min={10}
                step={10}
                value={targetSales}
                onChange={(e) => setTargetSales(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Mulai Proyek di Kantor AI
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
