import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  Copy,
  RotateCcw,
  Search,
  Square,
  X,
} from 'lucide-react';
import type { CashFlowTransaction, PeriodSummary } from '../types/cashflow';
import {
  formatDateID,
  formatIDR,
  getPeriodKeyForDate,
  getTodayLocalDate,
} from '../utils/cashflowPeriods';

type FilterMode = 'period' | 'dateRange';

interface SelectionCalculatorProps {
  transactions: CashFlowTransaction[];
  periods: PeriodSummary[];
  cutoffDay: number;
  initialPeriodKey?: string | null;
}

export function SelectionCalculator({
  transactions,
  periods,
  cutoffDay,
  initialPeriodKey = null,
}: SelectionCalculatorProps) {
  const today = useMemo(() => getTodayLocalDate(), []);
  const [filterMode, setFilterMode] = useState<FilterMode>('period');
  const [periodKey, setPeriodKey] = useState<string>(initialPeriodKey || '');
  const [startDate, setStartDate] = useState<string>(() => {
    if (transactions.length > 0) {
      return transactions[transactions.length - 1].date;
    }
    return today;
  });
  const [endDate, setEndDate] = useState<string>(() => {
    if (transactions.length > 0) {
      return transactions[0].date > today ? transactions[0].date : today;
    }
    return today;
  });
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [copied, setCopied] = useState(false);

  const validTransactionIds = useMemo(
    () => new Set(transactions.map((tx) => tx.id)),
    [transactions]
  );

  // Prune any selected ID that no longer exists in transactions
  const activeSelectedIds = useMemo(() => {
    const next = new Set<string>();
    for (const id of selectedIds) {
      if (validTransactionIds.has(id)) {
        next.add(id);
      }
    }
    return next;
  }, [selectedIds, validTransactionIds]);

  const isInvalidDateRange =
    filterMode === 'dateRange' &&
    Boolean(startDate) &&
    Boolean(endDate) &&
    startDate > endDate;

  const periodLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of periods) {
      map.set(p.periodKey, p.label);
    }
    return map;
  }, [periods]);

  const filteredTransactions = useMemo(() => {
    if (isInvalidDateRange) return [];
    const q = searchQuery.trim().toLowerCase();

    return transactions.filter((tx) => {
      if (filterMode === 'period') {
        if (periodKey) {
          const txPeriod = getPeriodKeyForDate(tx.date, cutoffDay);
          if (txPeriod !== periodKey) return false;
        }
      } else {
        if (startDate && tx.date < startDate) return false;
        if (endDate && tx.date > endDate) return false;
      }

      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;

      if (
        q &&
        !tx.description.toLowerCase().includes(q) &&
        !tx.category.toLowerCase().includes(q)
      ) {
        return false;
      }

      return true;
    });
  }, [
    transactions,
    filterMode,
    periodKey,
    cutoffDay,
    startDate,
    endDate,
    isInvalidDateRange,
    typeFilter,
    searchQuery,
  ]);

  const filteredIdSet = useMemo(
    () => new Set(filteredTransactions.map((tx) => tx.id)),
    [filteredTransactions]
  );

  const selectedTransactions = useMemo(
    () => transactions.filter((tx) => activeSelectedIds.has(tx.id)),
    [transactions, activeSelectedIds]
  );

  const hiddenSelectedCount = useMemo(() => {
    let count = 0;
    for (const id of activeSelectedIds) {
      if (!filteredIdSet.has(id)) count += 1;
    }
    return count;
  }, [activeSelectedIds, filteredIdSet]);

  const isUsingManualSelection = activeSelectedIds.size > 0;
  const calculationSource = isUsingManualSelection
    ? selectedTransactions
    : filteredTransactions;

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let incomeCount = 0;
    let expenseCount = 0;

    for (const tx of calculationSource) {
      if (tx.type === 'income') {
        income += tx.amount;
        incomeCount += 1;
      } else {
        expense += tx.amount;
        expenseCount += 1;
      }
    }

    return {
      income,
      expense,
      net: income - expense,
      count: calculationSource.length,
      incomeCount,
      expenseCount,
    };
  }, [calculationSource]);

  const filteredTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filteredTransactions) {
      if (tx.type === 'income') income += tx.amount;
      else expense += tx.amount;
    }
    return { income, expense, net: income - expense };
  }, [filteredTransactions]);

  const allFilteredSelected =
    filteredTransactions.length > 0 &&
    filteredTransactions.every((tx) => activeSelectedIds.has(tx.id));

  const toggleTransaction = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set<string>();
      for (const itemId of prev) {
        if (validTransactionIds.has(itemId)) {
          next.add(itemId);
        }
      }
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const tx of filteredTransactions) {
          next.delete(tx.id);
        }
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set<string>();
        for (const itemId of prev) {
          if (validTransactionIds.has(itemId)) {
            next.add(itemId);
          }
        }
        for (const tx of filteredTransactions) {
          next.add(tx.id);
        }
        return next;
      });
    }
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleResetFilters = () => {
    setFilterMode('period');
    setPeriodKey('');
    setStartDate(transactions.length > 0 ? transactions[transactions.length - 1].date : today);
    setEndDate(
      transactions.length > 0 && transactions[0].date > today ? transactions[0].date : today
    );
    setTypeFilter('all');
    setSearchQuery('');
  };

  const scopeDescription = useMemo(() => {
    if (isUsingManualSelection) {
      return `${totals.count} transaksi ditandai`;
    }
    if (filterMode === 'period') {
      return periodKey
        ? `Periode ${periodLabelMap.get(periodKey) || periodKey}`
        : 'Semua Periode';
    }
    if (startDate && endDate) {
      return `${formatDateID(startDate)} – ${formatDateID(endDate)}`;
    }
    if (startDate) return `Mulai ${formatDateID(startDate)}`;
    if (endDate) return `Sampai ${formatDateID(endDate)}`;
    return 'Semua Tanggal';
  }, [
    isUsingManualSelection,
    totals.count,
    filterMode,
    periodKey,
    periodLabelMap,
    startDate,
    endDate,
  ]);

  const handleCopySummary = async () => {
    const lines = [
      `Ringkasan Hitung Pilihan (${scopeDescription})`,
      `Jumlah transaksi: ${totals.count}`,
      `Total Pemasukan: +${formatIDR(totals.income)} (${totals.incomeCount} trx)`,
      `Total Pengeluaran: -${formatIDR(totals.expense)} (${totals.expenseCount} trx)`,
      `Total Bersih: ${formatIDR(totals.net)}`,
    ];

    if (calculationSource.length > 0 && calculationSource.length <= 50) {
      lines.push('', 'Rincian:');
      for (const tx of calculationSource) {
        const sign = tx.type === 'income' ? '+' : '-';
        lines.push(
          `- ${formatDateID(tx.date)} | ${tx.description} (${tx.category}): ${sign}${formatIDR(tx.amount)}`
        );
      }
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted browser contexts
    }
  };

  const hasActiveFilter =
    (filterMode === 'period' && periodKey !== '') ||
    filterMode === 'dateRange' ||
    typeFilter !== 'all' ||
    searchQuery.trim() !== '';

  return (
    <div className="space-y-6">
      {/* Calculation Summary Strip */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isUsingManualSelection
                ? `Hasil Penjumlahan Data Ditandai (${totals.count} transaksi)`
                : `Hasil Penjumlahan Seluruh Filter (${totals.count} transaksi)`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isUsingManualSelection ? (
                <>
                  Menghitung hanya item yang Anda centang
                  {hiddenSelectedCount > 0 && (
                    <span className="text-amber-700 dark:text-amber-400 font-medium">
                      {' '}
                      · {hiddenSelectedCount} item ditandai berada di luar filter saat ini
                    </span>
                  )}
                </>
              ) : (
                'Centang satu atau beberapa transaksi di bawah untuk menjumlahkan data tertentu saja.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {isUsingManualSelection && (
              <button
                type="button"
                onClick={handleClearSelection}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Hapus Tanda ({activeSelectedIds.size})
              </button>
            )}
            <button
              type="button"
              disabled={calculationSource.length === 0}
              onClick={() => void handleCopySummary()}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white rounded-lg transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Tersalin' : 'Salin Hasil'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-1.5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Pemasukan ({totals.incomeCount} trx)
            </div>
            <div className="font-mono tabular-nums text-base sm:text-xl font-bold text-emerald-700 dark:text-emerald-400 truncate">
              +{formatIDR(totals.income)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {scopeDescription}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-1.5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Pengeluaran ({totals.expenseCount} trx)
            </div>
            <div className="font-mono tabular-nums text-base sm:text-xl font-bold text-red-700 dark:text-red-400 truncate">
              -{formatIDR(totals.expense)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {scopeDescription}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-1.5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Bersih
            </div>
            <div
              className={`font-mono tabular-nums text-base sm:text-xl font-bold truncate ${
                totals.net < 0
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {formatIDR(totals.net)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {totals.incomeCount > 0 && totals.expenseCount > 0
                ? 'Pemasukan - Pengeluaran'
                : totals.expenseCount > 0
                  ? 'Akumulasi pengeluaran terpilih'
                  : totals.incomeCount > 0
                    ? 'Akumulasi pemasukan terpilih'
                    : 'Belum ada transaksi'}
            </div>
          </div>
        </div>
      </section>

      {/* Filters & Checkable Transaction List */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
              <button
                type="button"
                onClick={() => setFilterMode('period')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filterMode === 'period'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Per Periode
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('dateRange')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filterMode === 'dateRange'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Rentang Tanggal
              </button>
            </div>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white self-start sm:self-auto cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset filter
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            {filterMode === 'period' ? (
              <div className="md:col-span-4">
                <label
                  htmlFor="calc-period"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  Pilih Periode Siklus
                </label>
                <select
                  id="calc-period"
                  value={periodKey}
                  onChange={(e) => setPeriodKey(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400"
                >
                  <option value="">Semua Periode</option>
                  {periods.map((p) => (
                    <option key={p.periodKey} value={p.periodKey}>
                      {p.label} ({p.transactionCount} trx)
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <>
                <div className="md:col-span-2">
                  <label
                    htmlFor="calc-start-date"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Dari Tanggal
                  </label>
                  <input
                    id="calc-start-date"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400"
                  />
                </div>
                <div className="md:col-span-2">
                  <label
                    htmlFor="calc-end-date"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Sampai Tanggal
                  </label>
                  <input
                    id="calc-end-date"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400"
                  />
                </div>
              </>
            )}

            <div className="md:col-span-4">
              <label
                htmlFor="calc-search"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Cari Keterangan / Kategori
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="calc-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Contoh: Listrik, Gaji, Makan..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400"
                />
              </div>
            </div>

            <div className="md:col-span-4">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Jenis Transaksi
              </span>
              <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(['all', 'income', 'expense'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      typeFilter === t
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {t === 'all' ? 'Semua' : t === 'income' ? 'Masuk' : 'Keluar'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {isInvalidDateRange && (
            <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2">
              Tanggal mulai tidak boleh lebih besar dari tanggal akhir.
            </p>
          )}
        </div>

        {/* List Toolbar */}
        <div className="px-4 sm:px-6 py-2.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <button
            type="button"
            disabled={filteredTransactions.length === 0}
            onClick={handleToggleAllFiltered}
            className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 cursor-pointer"
          >
            {allFilteredSelected ? (
              <CheckSquare className="w-4 h-4 text-slate-900 dark:text-white" />
            ) : (
              <Square className="w-4 h-4 text-slate-400" />
            )}
            <span>
              {allFilteredSelected
                ? `Batalkan tanda (${filteredTransactions.length})`
                : `Tandai semua yang tampil (${filteredTransactions.length})`}
            </span>
          </button>

          {isUsingManualSelection && filteredTransactions.length > 0 && (
            <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Total filter: {formatIDR(filteredTotals.net)}
            </span>
          )}
        </div>

        {/* Checkable Rows (Responsive without horizontal scroll) */}
        {filteredTransactions.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Tidak ada transaksi yang cocok dengan filter
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ubah periode, rentang tanggal, jenis transaksi, atau kata kunci pencarian untuk menampilkan data.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredTransactions.map((tx) => {
              const isChecked = activeSelectedIds.has(tx.id);
              const txPeriodKey = getPeriodKeyForDate(tx.date, cutoffDay);
              const periodLabel = periodLabelMap.get(txPeriodKey) || txPeriodKey;

              return (
                <li key={tx.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isChecked}
                    onClick={() => toggleTransaction(tx.id)}
                    className={`w-full text-left px-4 sm:px-6 py-3 flex items-center gap-3 sm:gap-4 transition-colors cursor-pointer ${
                      isChecked
                        ? 'bg-slate-100/90 dark:bg-slate-800/90'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <span className="shrink-0 flex items-center justify-center w-5 h-5">
                      {isChecked ? (
                        <CheckSquare className="w-4.5 h-4.5 text-slate-900 dark:text-white" />
                      ) : (
                        <Square className="w-4.5 h-4.5 text-slate-400 dark:text-slate-500" />
                      )}
                    </span>

                    <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-12 sm:items-center gap-0.5 sm:gap-3">
                      <div className="hidden sm:block sm:col-span-2 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatDateID(tx.date)}
                      </div>
                      <div className="sm:col-span-5 min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {tx.description}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          <span className="sm:hidden font-mono tabular-nums">
                            {formatDateID(tx.date)} ·{' '}
                          </span>
                          {tx.category}
                        </div>
                      </div>
                      <div className="hidden md:block md:col-span-3 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {periodLabel}
                      </div>
                      <div
                        className={`hidden sm:block sm:col-span-5 md:col-span-2 text-right font-mono tabular-nums text-sm font-semibold whitespace-nowrap ${
                          tx.type === 'income'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatIDR(tx.amount)}
                      </div>
                    </div>

                    <div
                      className={`sm:hidden text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap shrink-0 ${
                        tx.type === 'income'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatIDR(tx.amount)}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
