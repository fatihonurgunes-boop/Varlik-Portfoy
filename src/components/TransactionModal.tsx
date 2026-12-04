import React, { useEffect, useState } from 'react';
import { X, ArrowDownLeft, ArrowUpRight, RefreshCw } from 'lucide-react';
import type {
  MarketAsset,
  TransactionType,
  WalletAccount,
  WalletHolding,
} from '../types/portfolio';
import { formatQuantity, formatTRY } from '../utils/format';

interface TransactionModalProps {
  asset: MarketAsset | null;
  wallets: WalletAccount[];
  defaultWalletId: string;
  getHoldingForWallet: (walletId: string, assetId: string) => WalletHolding | undefined;
  initialType?: TransactionType;
  onClose: () => void;
  onSubmit: (payload: {
    walletId: string;
    asset: MarketAsset;
    type: TransactionType;
    quantity: number;
    unitPrice: number;
    date: string;
    note?: string;
  }) => void;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  asset,
  wallets,
  defaultWalletId,
  getHoldingForWallet,
  initialType = 'BUY',
  onClose,
  onSubmit,
}) => {
  const [selectedWalletId, setSelectedWalletId] = useState<string>(defaultWalletId);
  const [txType, setTxType] = useState<TransactionType>(initialType);
  const [quantityStr, setQuantityStr] = useState<string>('1');
  const [priceStr, setPriceStr] = useState<string>('');
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState<string>('');
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (!asset) return;
    const validDefault =
      wallets.some((w) => w.id === defaultWalletId)
        ? defaultWalletId
        : wallets[0]?.id ?? 'default-wallet';
    setSelectedWalletId(validDefault);
    setTxType(initialType);
    const defaultPrice = initialType === 'BUY' ? asset.sellPrice : asset.buyPrice;
    setPriceStr(String(defaultPrice));
    setQuantityStr(asset.category === 'bist' ? '10' : '1');
    setDate(new Date().toISOString().slice(0, 10));
    setNote('');
    setError('');
  }, [asset, initialType, defaultWalletId, wallets]);

  useEffect(() => {
    if (!asset) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [asset, onClose]);

  if (!asset) return null;

  const existingHolding = getHoldingForWallet(selectedWalletId, asset.id);
  const qty = Number.parseFloat(quantityStr.replace(',', '.'));
  const unitPrice = Number.parseFloat(priceStr.replace(',', '.'));
  const validQty = Number.isFinite(qty) && qty > 0;
  const validPrice = Number.isFinite(unitPrice) && unitPrice > 0;
  const totalAmount = validQty && validPrice ? qty * unitPrice : 0;

  const heldQty = existingHolding?.totalQuantity ?? 0;
  const heldCost = existingHolding?.totalCost ?? 0;
  const heldAvg = existingHolding?.avgCost ?? 0;

  const projectedAvgCost =
    txType === 'BUY' && validQty && validPrice
      ? (heldCost + totalAmount) / (heldQty + qty)
      : heldAvg;

  const projectedRealizedPnl =
    txType === 'SELL' && validQty && validPrice && existingHolding
      ? qty * (unitPrice - heldAvg)
      : 0;

  const handleTypeSwitch = (nextType: TransactionType) => {
    setTxType(nextType);
    setError('');
    setPriceStr(String(nextType === 'BUY' ? asset.sellPrice : asset.buyPrice));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validQty) {
      setError('Lütfen sıfırdan büyük geçerli bir miktar girin.');
      return;
    }
    if (!validPrice) {
      setError('Lütfen sıfırdan büyük geçerli bir birim fiyat girin.');
      return;
    }
    if (txType === 'SELL' && qty > heldQty + 1e-6) {
      setError(`Seçili cüzdanda satabileceğiniz maksimum miktar: ${formatQuantity(heldQty)} ${asset.unit}`);
      return;
    }
    onSubmit({
      walletId: selectedWalletId,
      asset,
      type: txType,
      quantity: qty,
      unitPrice,
      date,
      note: note.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {asset.subCategory} · {asset.unit}
            </p>
            <h2
              id="tx-modal-title"
              className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {asset.name} ({asset.symbol})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Kapat"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {/* Target Wallet Selector */}
          <div>
            <label
              htmlFor="tx-wallet"
              className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Hedef Cüzdan
            </label>
            <select
              id="tx-wallet"
              value={selectedWalletId}
              onChange={(e) => {
                setSelectedWalletId(e.target.value);
                setError('');
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          {/* Live Bid / Ask Reference Strip */}
          <div className="grid grid-cols-2 divide-x divide-slate-200 rounded-lg border border-slate-200 bg-slate-50 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="px-4 py-2.5">
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Canlı Alış (Bozdurma)
              </span>
              <span className="mt-0.5 block font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatTRY(asset.buyPrice)}
              </span>
            </div>
            <div className="px-4 py-2.5">
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Canlı Satış (Piyasa)
              </span>
              <span className="mt-0.5 block font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatTRY(asset.sellPrice)}
              </span>
            </div>
          </div>

          {/* Transaction Type Segmented Switch */}
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => handleTypeSwitch('BUY')}
              className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                txType === 'BUY'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <ArrowDownLeft className="h-4 w-4" />
              Alış (Cüzdana Ekle)
            </button>
            <button
              type="button"
              onClick={() => handleTypeSwitch('SELL')}
              disabled={heldQty <= 0}
              className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-sm font-semibold transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45 ${
                txType === 'SELL'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <ArrowUpRight className="h-4 w-4" />
              Satış {heldQty > 0 ? `(${formatQuantity(heldQty)})` : ''}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="tx-qty"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Miktar ({asset.unit})
                </label>
                {txType === 'SELL' && heldQty > 0 && (
                  <div className="flex items-center gap-1.5 text-xs">
                    {[0.25, 0.5, 1].map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() =>
                          setQuantityStr(String(Number((heldQty * ratio).toFixed(4))))
                        }
                        className="font-mono font-medium text-teal-700 hover:underline dark:text-teal-400"
                      >
                        %{ratio * 100}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <input
                id="tx-qty"
                type="number"
                step="any"
                min="0"
                value={quantityStr}
                onChange={(e) => {
                  setQuantityStr(e.target.value);
                  setError('');
                }}
                placeholder="Örn: 1 veya 0.5"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="tx-price"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Birim {txType === 'BUY' ? 'Alış' : 'Satış'} Fiyatı (₺)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setPriceStr(String(txType === 'BUY' ? asset.sellPrice : asset.buyPrice))
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
                >
                  <RefreshCw className="h-3 w-3" />
                  Canlı Fiyat
                </button>
              </div>
              <input
                id="tx-price"
                type="number"
                step="any"
                min="0"
                value={priceStr}
                onChange={(e) => {
                  setPriceStr(e.target.value);
                  setError('');
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="tx-date"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                İşlem Tarihi
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="tx-note"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Not (Opsiyonel)
              </label>
              <input
                id="tx-note"
                type="text"
                maxLength={60}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Örn: Uzun vadeli birikim"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Calculation Preview */}
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-400">Toplam İşlem Tutarı</span>
              <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatTRY(totalAmount)}
              </span>
            </div>
            {txType === 'BUY' && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  İşlem Sonrası Ort. Maliyet
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                  {formatTRY(projectedAvgCost)}
                </span>
              </div>
            )}
            {txType === 'SELL' && existingHolding && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  Gerçekleşecek Kâr / Zarar
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    projectedRealizedPnl >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {projectedRealizedPnl >= 0 ? '+' : ''}
                  {formatTRY(projectedRealizedPnl)}
                </span>
              </div>
            )}
          </div>

          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              İptal
            </button>
            <button
              type="submit"
              className={`rounded-lg px-5 py-2 text-sm font-semibold text-white transition-colors ${
                txType === 'BUY'
                  ? 'bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {txType === 'BUY' ? 'Cüzdana Ekle' : 'Satışı Kaydet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
