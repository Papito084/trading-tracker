/* ==========================================================================
   Trading Tracker — Core Application Logic (Vanilla JS)
   ========================================================================== */

(() => {
    'use strict';

    // --- STORAGE KEYS (100% compatibles con versiones anteriores) ---
    const KEYS = {
        ACCOUNTS: 'tradingTrackerAccounts',
        TRANSACTIONS: 'tradingTrackerTransactions',
        DARK_MODE: 'tradingTrackerDarkMode',
    };

    // --- SAFE LOCALSTORAGE HELPERS ---
    function loadJSON(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return fallback;
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : fallback;
        } catch (err) {
            console.warn(`Error leyendo "${key}" de localStorage:`, err);
            return fallback;
        }
    }

    function saveJSON(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch (err) {
            console.error(`Error guardando "${key}" en localStorage:`, err);
            showToast('No se pudo guardar en el navegador (almacenamiento lleno o bloqueado).', 'error');
            return false;
        }
    }

    // --- UTILITIES ---
    const toInputDate = (date) => {
        const d = date instanceof Date ? date : new Date(date);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const escapeHtml = (value) => {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };

    const currencyFormatter = new Intl.NumberFormat('es-ES', {
        style: 'currency',
        currency: 'USD',
        currencyDisplay: 'narrowSymbol',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
        useGrouping: 'always',
    });

    const axisCurrencyFormatter = new Intl.NumberFormat('es-ES', {
        style: 'currency',
        currency: 'USD',
        currencyDisplay: 'narrowSymbol',
        maximumFractionDigits: 0,
        useGrouping: 'always',
    });

    const formatCurrency = (num) => currencyFormatter.format(Number(num) || 0);

    const formatShortDate = (isoDate) => {
        if (!isoDate) return '—';
        const parts = String(isoDate).split('-');
        if (parts.length !== 3) return isoDate;
        const [y, m, d] = parts;
        const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
        return `${parseInt(d, 10)} ${months[parseInt(m, 10) - 1] || m} ${y.slice(-2)}`;
    };

    const isDarkMode = () => document.documentElement.classList.contains('dark');

    const nextId = (list) => {
        const now = Date.now();
        return list.some((item) => item.id === now) ? now + Math.floor(Math.random() * 1000) + 1 : now;
    };

    // --- STATE ---
    let accounts = loadJSON(KEYS.ACCOUNTS, []);
    let transactions = loadJSON(KEYS.TRANSACTIONS, []);

    const filters = {
        section: 'dashboard',
        range: 'ytd',
        accType: 'all',
        accStatus: 'all',
        accSearch: '',
        txType: 'all',
        txSearch: '',
    };

    let capitalChart = null;
    let pendingConfirmAction = null;

    // --- DOM CACHE ---
    const $ = (id) => document.getElementById(id);

    const dom = {
        pageTitle: $('page-title'),
        pageSubtitle: $('page-subtitle'),
        dashboardControls: $('dashboard-controls'),
        filterStart: $('filter-start'),
        filterEnd: $('filter-end'),
        sidebarAccountsCount: $('sidebar-accounts-count'),
        sidebarTxCount: $('sidebar-tx-count'),
        accountsSearch: $('accounts-search'),
        accountsBody: $('accounts-table-body'),
        accountsSummary: $('accounts-table-summary'),
        accountsEmpty: $('empty-state'),
        txSearch: $('tx-search'),
        txBody: $('tx-table-body'),
        txEmpty: $('tx-empty-state'),
        toastContainer: $('toast-container'),
        importInput: $('import-json-input'),
    };

    // --- TOAST NOTIFICATIONS ---
    function showToast(message, type = 'success') {
        const palette = {
            success: {
                icon: 'fa-circle-check text-emerald-500',
                border: 'border-emerald-500/20',
            },
            error: {
                icon: 'fa-circle-xmark text-rose-500',
                border: 'border-rose-500/20',
            },
            info: {
                icon: 'fa-circle-info text-brand-500',
                border: 'border-brand-500/20',
            },
        };
        const style = palette[type] || palette.info;

        const el = document.createElement('div');
        el.className = `toast-item pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border ${style.border} shadow-lg text-xs font-medium text-zinc-800 dark:text-zinc-100`;
        el.innerHTML = `<i class="fa-solid ${style.icon} text-sm shrink-0"></i><span class="leading-snug">${escapeHtml(message)}</span>`;
        dom.toastContainer.appendChild(el);

        setTimeout(() => {
            el.classList.add('is-leaving');
            setTimeout(() => el.remove(), 160);
        }, 3000);
    }

    // --- THEME ---
    function updateThemeIcons() {
        const dark = isDarkMode();
        document.querySelectorAll('.theme-toggle-btn').forEach((btn) => {
            btn.innerHTML = dark
                ? '<i class="fa-solid fa-sun text-xs"></i>'
                : '<i class="fa-solid fa-moon text-xs"></i>';
            btn.setAttribute('title', dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
        });
    }

    function applyChartThemeDefaults() {
        if (typeof Chart === 'undefined') return;
        const dark = isDarkMode();
        Chart.defaults.color = dark ? '#a1a1aa' : '#71717a';
        Chart.defaults.borderColor = dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
        Chart.defaults.font.family = "'Inter', system-ui, -apple-system, sans-serif";
    }

    function toggleDarkMode() {
        document.documentElement.classList.toggle('dark');
        const dark = isDarkMode();
        try {
            localStorage.setItem(KEYS.DARK_MODE, String(dark));
        } catch (_) {}
        updateThemeIcons();
        applyChartThemeDefaults();
        renderDashboard();
    }

    // --- MODALS ---
    function openModal(id) {
        const el = $(id);
        if (!el) return;
        el.classList.remove('hidden');
        // Force reflow so CSS transition triggers smoothly
        void el.offsetWidth;
        el.classList.add('is-open');
        document.body.classList.add('modal-active');
    }

    function closeModal(id) {
        const el = $(id);
        if (!el || el.classList.contains('hidden')) return;
        el.classList.remove('is-open');
        setTimeout(() => {
            el.classList.add('hidden');
            if (!document.querySelector('.modal-backdrop:not(.hidden)')) {
                document.body.classList.remove('modal-active');
            }
        }, 180);
    }

    function askConfirm({ title, message, confirmText = 'Eliminar', onConfirm }) {
        $('confirm-title').textContent = title;
        $('confirm-message').textContent = message;
        $('confirm-accept-btn').textContent = confirmText;
        pendingConfirmAction = onConfirm;
        openModal('modal-confirm');
    }

    // --- PERSISTENCE ---
    function persistAndRender() {
        saveJSON(KEYS.ACCOUNTS, accounts);
        saveJSON(KEYS.TRANSACTIONS, transactions);
        renderAll();
    }

    // --- NAVIGATION ---
    const SECTION_META = {
        dashboard: {
            title: 'Dashboard',
            subtitle: 'Resumen financiero de tu portafolio de fondeo',
        },
        cuentas: {
            title: 'Cuentas',
            subtitle: 'Gestiona tus evaluaciones y cuentas live',
        },
        movimientos: {
            title: 'Movimientos',
            subtitle: 'Historial completo de retiros, gastos y comisiones',
        },
    };

    function showSection(sectionId) {
        if (!SECTION_META[sectionId]) return;
        filters.section = sectionId;

        document.querySelectorAll('main > section').forEach((sec) => {
            sec.classList.toggle('hidden', sec.id !== `section-${sectionId}`);
        });

        document.querySelectorAll('.nav-btn, .mobile-nav-btn').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.nav === sectionId);
        });

        dom.pageTitle.textContent = SECTION_META[sectionId].title;
        dom.pageSubtitle.textContent = SECTION_META[sectionId].subtitle;
        dom.dashboardControls.style.display = sectionId === 'dashboard' ? 'flex' : 'none';

        if (sectionId === 'dashboard') renderDashboard();
        if (sectionId === 'cuentas') renderAccounts();
        if (sectionId === 'movimientos') renderTransactions();
    }

    // --- DATE RANGE PRESETS ---
    function applyDateRange(preset) {
        filters.range = preset;
        const today = new Date();
        let start;

        if (preset === '7d') {
            start = new Date(today);
            start.setDate(today.getDate() - 7);
        } else if (preset === '30d') {
            start = new Date(today);
            start.setDate(today.getDate() - 30);
        } else if (preset === 'ytd') {
            start = new Date(today.getFullYear(), 0, 1);
        } else if (preset === 'all') {
            const dates = [
                ...accounts.map((a) => a.createdAt),
                ...transactions.map((t) => t.date),
            ].filter(Boolean).sort();
            start = dates.length ? new Date(dates[0] + 'T00:00:00') : new Date(today.getFullYear(), 0, 1);
        }

        if (start) dom.filterStart.value = toInputDate(start);
        dom.filterEnd.value = toInputDate(today);

        document.querySelectorAll('.range-btn').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.range === preset);
        });

        renderDashboard();
    }

    // --- ACCOUNT CRUD ---
    function openAccountModal(accountId = null) {
        const form = $('form-account');
        const title = $('modal-account-title');
        const costGroup = $('cost-field-group');

        form.reset();

        if (accountId !== null) {
            const acc = accounts.find((a) => a.id === accountId);
            if (!acc) return;
            title.textContent = 'Editar Cuenta';
            $('acc-id').value = String(acc.id);
            $('acc-firm').value = acc.firm || '';
            $('acc-size').value = acc.size || '';
            $('acc-name').value = acc.name || '';
            $('acc-type').value = acc.type || 'Evaluación';
            $('acc-status').value = acc.status || 'Activa';
            $('acc-date').value = acc.createdAt || toInputDate(new Date());
            costGroup.style.display = 'none';
        } else {
            title.textContent = 'Nueva Cuenta';
            $('acc-id').value = '';
            $('acc-date').value = toInputDate(new Date());
            costGroup.style.display = 'block';
        }

        openModal('modal-account');
        setTimeout(() => $('acc-firm').focus(), 60);
    }

    function handleAccountSubmit(e) {
        e.preventDefault();
        const idRaw = $('acc-id').value;
        const firm = $('acc-firm').value.trim();
        const size = $('acc-size').value.trim();
        const name = $('acc-name').value.trim();
        const type = $('acc-type').value;
        const status = $('acc-status').value;
        const createdAt = $('acc-date').value;

        if (!firm || !name || !createdAt) {
            showToast('Completa los campos obligatorios.', 'error');
            return;
        }

        if (idRaw) {
            const id = Number(idRaw);
            const acc = accounts.find((a) => a.id === id);
            if (acc) {
                acc.firm = firm;
                acc.size = size;
                acc.name = name;
                acc.type = type;
                acc.status = status;
                acc.createdAt = createdAt;
                showToast('Cuenta actualizada correctamente.', 'success');
            }
        } else {
            const newAccount = {
                id: nextId(accounts),
                firm,
                size,
                name,
                type,
                status,
                createdAt,
            };
            accounts.push(newAccount);

            const costVal = parseFloat($('acc-cost').value);
            if (!Number.isNaN(costVal) && costVal > 0) {
                transactions.push({
                    id: nextId(transactions),
                    accountId: newAccount.id,
                    type: 'Gasto',
                    amount: Math.round(costVal * 100) / 100,
                    date: createdAt,
                    note: 'Coste inicial de cuenta',
                });
            }
            showToast(`Cuenta "${name}" creada.`, 'success');
        }

        closeModal('modal-account');
        persistAndRender();
    }

    function confirmDeleteAccount(accountId) {
        const acc = accounts.find((a) => a.id === accountId);
        if (!acc) return;
        const txCount = transactions.filter((t) => t.accountId === accountId).length;
        const extra = txCount > 0 ? ` También se eliminarán ${txCount} movimiento(s) asociado(s).` : '';
        askConfirm({
            title: `Eliminar "${acc.name}"`,
            message: `Se borrará la cuenta de ${acc.firm}.${extra} Esta acción no se puede deshacer.`,
            confirmText: 'Eliminar cuenta',
            onConfirm: () => {
                accounts = accounts.filter((a) => a.id !== accountId);
                transactions = transactions.filter((t) => t.accountId !== accountId);
                persistAndRender();
                showToast('Cuenta eliminada.', 'info');
            },
        });
    }

    // --- TRANSACTION CRUD ---
    function populateAccountSelect(selectedId = null) {
        const select = $('trans-acc-select');
        if (accounts.length === 0) {
            select.innerHTML = '<option value="">No hay cuentas creadas</option>';
            return false;
        }
        select.innerHTML = accounts
            .map((a) => {
                const label = `${a.name} — ${a.firm}${a.size ? ` (${a.size})` : ''}`;
                const selected = selectedId !== null && a.id === selectedId ? ' selected' : '';
                return `<option value="${a.id}"${selected}>${escapeHtml(label)}</option>`;
            })
            .join('');
        return true;
    }

    function openTransactionModal({ accountId = null, txId = null } = {}) {
        if (accounts.length === 0) {
            showToast('Crea primero una cuenta antes de registrar movimientos.', 'info');
            openAccountModal();
            return;
        }

        const form = $('form-transaction');
        form.reset();

        if (txId !== null) {
            const tx = transactions.find((t) => t.id === txId);
            if (!tx) return;
            $('trans-title').textContent = 'Editar Movimiento';
            $('trans-subtitle').textContent = 'Modifica los datos de esta operación';
            $('trans-submit-btn').textContent = 'Guardar Cambios';
            $('trans-id').value = String(tx.id);
            populateAccountSelect(tx.accountId);
            const radio = document.querySelector(`input[name="transType"][value="${tx.type}"]`);
            if (radio) radio.checked = true;
            $('trans-amount').value = tx.amount;
            $('trans-date').value = tx.date || toInputDate(new Date());
            $('trans-note').value = tx.note || '';
        } else {
            $('trans-title').textContent = 'Registrar Movimiento';
            const targetAcc = accounts.find((a) => a.id === accountId);
            $('trans-subtitle').textContent = targetAcc
                ? `Cuenta: ${targetAcc.name} (${targetAcc.firm})`
                : 'Asocia un retiro o gasto a una cuenta';
            $('trans-submit-btn').textContent = 'Registrar';
            $('trans-id').value = '';
            populateAccountSelect(accountId ?? accounts[0].id);
            document.querySelector('input[name="transType"][value="Retiro"]').checked = true;
            $('trans-date').value = toInputDate(new Date());
            $('trans-note').value = '';
        }

        openModal('modal-transaction');
        setTimeout(() => $('trans-amount').focus(), 60);
    }

    function handleTransactionSubmit(e) {
        e.preventDefault();
        const txIdRaw = $('trans-id').value;
        const accountId = Number($('trans-acc-select').value);
        const typeEl = document.querySelector('input[name="transType"]:checked');
        const type = typeEl ? typeEl.value : 'Retiro';
        const amount = Math.round(parseFloat($('trans-amount').value) * 100) / 100;
        const date = $('trans-date').value;
        const note = $('trans-note').value.trim();

        if (!accountId || Number.isNaN(amount) || amount <= 0 || !date) {
            showToast('Introduce un monto positivo y una fecha válida.', 'error');
            return;
        }

        if (txIdRaw) {
            const tx = transactions.find((t) => t.id === Number(txIdRaw));
            if (tx) {
                tx.accountId = accountId;
                tx.type = type;
                tx.amount = amount;
                tx.date = date;
                tx.note = note;
                showToast('Movimiento actualizado.', 'success');
            }
        } else {
            transactions.push({
                id: nextId(transactions),
                accountId,
                type,
                amount,
                date,
                note,
            });
            showToast(`${type} de ${formatCurrency(amount)} registrado.`, 'success');
        }

        closeModal('modal-transaction');
        persistAndRender();
    }

    function confirmDeleteTransaction(txId) {
        const tx = transactions.find((t) => t.id === txId);
        if (!tx) return;
        const acc = accounts.find((a) => a.id === tx.accountId);
        askConfirm({
            title: `Eliminar ${tx.type.toLowerCase()}`,
            message: `Se eliminará el ${tx.type.toLowerCase()} de ${formatCurrency(tx.amount)}${acc ? ` en "${acc.name}"` : ''} del ${formatShortDate(tx.date)}.`,
            confirmText: 'Eliminar',
            onConfirm: () => {
                transactions = transactions.filter((t) => t.id !== txId);
                persistAndRender();
                showToast('Movimiento eliminado.', 'info');
            },
        });
    }

    // --- FINANCIAL CALCULATIONS ---
    function getAccountFinancials(accId) {
        let expenses = 0;
        let winnings = 0;
        for (const t of transactions) {
            if (t.accountId !== accId) continue;
            if (t.type === 'Gasto') expenses += Number(t.amount) || 0;
            else if (t.type === 'Retiro') winnings += Number(t.amount) || 0;
        }
        return { expenses, winnings, profit: winnings - expenses };
    }

    // --- RENDERING ---
    function renderAll() {
        dom.sidebarAccountsCount.textContent = String(accounts.length);
        dom.sidebarTxCount.textContent = String(transactions.length);
        renderDashboard();
        renderAccounts();
        renderTransactions();
    }

    function renderAccounts() {
        const q = filters.accSearch.trim().toLowerCase();
        const filtered = accounts.filter((acc) => {
            if (filters.accType !== 'all' && acc.type !== filters.accType) return false;
            if (filters.accStatus !== 'all' && acc.status !== filters.accStatus) return false;
            if (q) {
                const hay = `${acc.name} ${acc.firm} ${acc.size || ''} ${acc.type} ${acc.status}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        dom.accountsSummary.textContent = `${filtered.length} ${filtered.length === 1 ? 'cuenta' : 'cuentas'}`;
        dom.accountsBody.innerHTML = '';

        if (filtered.length === 0) {
            dom.accountsEmpty.classList.remove('hidden');
            return;
        }
        dom.accountsEmpty.classList.add('hidden');

        const statusClasses = {
            Activa: 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20',
            Passed: 'bg-brand-500/10 text-brand-700 dark:text-brand-300 border-brand-500/20',
            Suspendida: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
        };

        const rows = filtered
            .slice()
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
            .map((acc) => {
                const fin = getAccountFinancials(acc.id);
                const typeBadge =
                    acc.type === 'Live'
                        ? '<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">Live</span>'
                        : '<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">Evaluación</span>';
                const statusBadge = `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${statusClasses[acc.status] || 'bg-zinc-100 text-zinc-700 border-zinc-200'}">${escapeHtml(acc.status)}</span>`;
                const sizeChip = acc.size
                    ? `<span class="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">${escapeHtml(acc.size)}</span>`
                    : '';
                const profitColor =
                    fin.profit > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : fin.profit < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-zinc-500 dark:text-zinc-400';

                return `
                    <tr class="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-ui">
                        <td class="px-5 py-3.5 whitespace-nowrap">
                            <div class="font-medium text-zinc-900 dark:text-zinc-100">${escapeHtml(acc.name)}${sizeChip}</div>
                            <div class="text-[11px] font-mono text-zinc-400">${formatShortDate(acc.createdAt)}</div>
                        </td>
                        <td class="px-5 py-3.5 whitespace-nowrap text-zinc-600 dark:text-zinc-300">${escapeHtml(acc.firm)}</td>
                        <td class="px-5 py-3.5 whitespace-nowrap">${typeBadge}</td>
                        <td class="px-5 py-3.5 whitespace-nowrap">${statusBadge}</td>
                        <td class="px-5 py-3.5 whitespace-nowrap text-right font-mono tabular-nums text-xs text-rose-600 dark:text-rose-400">-${formatCurrency(fin.expenses)}</td>
                        <td class="px-5 py-3.5 whitespace-nowrap text-right font-mono tabular-nums text-xs text-emerald-600 dark:text-emerald-400">+${formatCurrency(fin.winnings)}</td>
                        <td class="px-5 py-3.5 whitespace-nowrap text-right font-mono tabular-nums text-xs font-semibold ${profitColor}">${fin.profit > 0 ? '+' : ''}${formatCurrency(fin.profit)}</td>
                        <td class="px-5 py-3.5 whitespace-nowrap text-right">
                            <div class="inline-flex items-center gap-1">
                                <button type="button" data-action="add-tx" data-id="${acc.id}" title="Registrar retiro o gasto" aria-label="Registrar movimiento en ${escapeHtml(acc.name)}" class="p-1.5 rounded-lg text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-500/10 transition-ui">
                                    <i class="fa-solid fa-circle-plus text-sm"></i>
                                </button>
                                <button type="button" data-action="edit-acc" data-id="${acc.id}" title="Editar cuenta" aria-label="Editar ${escapeHtml(acc.name)}" class="p-1.5 rounded-lg text-zinc-400 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-brand-500/10 transition-ui">
                                    <i class="fa-solid fa-pen text-xs"></i>
                                </button>
                                <button type="button" data-action="delete-acc" data-id="${acc.id}" title="Eliminar cuenta" aria-label="Eliminar ${escapeHtml(acc.name)}" class="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-ui">
                                    <i class="fa-solid fa-trash text-xs"></i>
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            })
            .join('');

        dom.accountsBody.innerHTML = rows;
    }

    function getFilteredTransactions() {
        const q = filters.txSearch.trim().toLowerCase();
        return transactions
            .filter((t) => {
                if (filters.txType !== 'all' && t.type !== filters.txType) return false;
                if (q) {
                    const acc = accounts.find((a) => a.id === t.accountId);
                    const hay = `${t.date} ${t.type} ${t.note || ''} ${acc ? `${acc.name} ${acc.firm}` : ''}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                }
                return true;
            })
            .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id - a.id);
    }

    function renderTransactions() {
        const list = getFilteredTransactions();

        let totalIn = 0;
        let totalOut = 0;
        for (const t of list) {
            if (t.type === 'Retiro') totalIn += Number(t.amount) || 0;
            else totalOut += Number(t.amount) || 0;
        }
        const net = totalIn - totalOut;

        $('tx-summary-count').textContent = String(list.length);
        $('tx-summary-in').textContent = formatCurrency(totalIn);
        $('tx-summary-out').textContent = formatCurrency(totalOut);
        const netEl = $('tx-summary-net');
        netEl.textContent = `${net > 0 ? '+' : ''}${formatCurrency(net)}`;
        netEl.className = `text-xl font-semibold font-mono tabular-nums mt-1 ${
            net > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : net < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-zinc-900 dark:text-zinc-50'
        }`;

        if (list.length === 0) {
            dom.txBody.innerHTML = '';
            dom.txEmpty.classList.remove('hidden');
            return;
        }
        dom.txEmpty.classList.add('hidden');

        dom.txBody.innerHTML = list
            .map((t) => {
                const acc = accounts.find((a) => a.id === t.accountId);
                const isRetiro = t.type === 'Retiro';
                const badge = isRetiro
                    ? '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"><i class="fa-solid fa-arrow-up text-[9px]"></i>Retiro</span>'
                    : '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20"><i class="fa-solid fa-arrow-down text-[9px]"></i>Gasto</span>';

                return `
                    <tr class="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-ui">
                        <td class="px-5 py-3.5 whitespace-nowrap font-mono text-xs text-zinc-500 dark:text-zinc-400">${formatShortDate(t.date)}</td>
                        <td class="px-5 py-3.5 whitespace-nowrap">
                            <div class="text-sm font-medium text-zinc-900 dark:text-zinc-100">${escapeHtml(acc ? acc.name : 'Cuenta eliminada')}</div>
                            <div class="text-[11px] text-zinc-400">${escapeHtml(acc ? acc.firm : '—')}</div>
                        </td>
                        <td class="px-5 py-3.5 whitespace-nowrap">${badge}</td>
                        <td class="px-5 py-3.5 text-xs text-zinc-500 dark:text-zinc-400 max-w-xs truncate">${escapeHtml(t.note || '—')}</td>
                        <td class="px-5 py-3.5 whitespace-nowrap text-right font-mono tabular-nums text-xs font-semibold ${isRetiro ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">
                            ${isRetiro ? '+' : '-'}${formatCurrency(t.amount)}
                        </td>
                        <td class="px-5 py-3.5 whitespace-nowrap text-right">
                            <div class="inline-flex items-center gap-1">
                                <button type="button" data-action="edit-tx" data-id="${t.id}" title="Editar movimiento" aria-label="Editar movimiento" class="p-1.5 rounded-lg text-zinc-400 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-brand-500/10 transition-ui">
                                    <i class="fa-solid fa-pen text-xs"></i>
                                </button>
                                <button type="button" data-action="delete-tx" data-id="${t.id}" title="Eliminar movimiento" aria-label="Eliminar movimiento" class="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-ui">
                                    <i class="fa-solid fa-trash text-xs"></i>
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            })
            .join('');
    }

    function renderDashboard() {
        const startDate = dom.filterStart.value;
        const endDate = dom.filterEnd.value;
        const inRange = (d) => (!startDate || d >= startDate) && (!endDate || d <= endDate);

        const filteredTrans = transactions.filter((t) => t.date && inRange(t.date));
        const accountsInRange = accounts.filter((a) => a.createdAt && inRange(a.createdAt));

        const evalsInRange = accountsInRange.filter((a) => a.type === 'Evaluación');
        const liveInRange = accountsInRange.filter((a) => a.type === 'Live');
        const activeEvals = accounts.filter((a) => a.type === 'Evaluación' && a.status === 'Activa').length;
        const activeLive = accounts.filter((a) => a.type === 'Live' && a.status === 'Activa').length;

        $('total-evals').textContent = String(evalsInRange.length);
        $('evals-active').textContent = `${activeEvals} ${activeEvals === 1 ? 'activa' : 'activas'}`;
        $('total-live').textContent = String(liveInRange.length);
        $('live-active').textContent = `${activeLive} ${activeLive === 1 ? 'activa' : 'activas'}`;

        // Funding Ratio (solo evaluaciones con resultado final)
        const passedCount = evalsInRange.filter((a) => a.status === 'Passed').length;
        const suspendedCount = evalsInRange.filter((a) => a.status === 'Suspendida').length;
        const decided = passedCount + suspendedCount;
        const ratio = decided > 0 ? (passedCount / decided) * 100 : 0;

        // Money metrics
        const expenseTxs = filteredTrans.filter((t) => t.type === 'Gasto');
        const withdrawalTxs = filteredTrans.filter((t) => t.type === 'Retiro');
        const expenses = expenseTxs.reduce((s, t) => s + (Number(t.amount) || 0), 0);
        const winnings = withdrawalTxs.reduce((s, t) => s + (Number(t.amount) || 0), 0);
        const net = winnings - expenses;
        const avgWithdrawal = withdrawalTxs.length > 0 ? winnings / withdrawalTxs.length : 0;
        const roi = expenses > 0 ? (net / expenses) * 100 : 0;

        $('funding-ratio').textContent = `${ratio.toFixed(1)}%`;
        $('ratio-detail').textContent = decided > 0 ? `${passedCount}P / ${suspendedCount}S` : 'Passed vs Susp.';
        $('total-retiros-count').textContent = `${withdrawalTxs.length} ${withdrawalTxs.length === 1 ? 'retiro' : 'retiros'}`;

        $('total-expenses').textContent = formatCurrency(expenses);
        $('expenses-count').textContent = `${expenseTxs.length} ${expenseTxs.length === 1 ? 'cargo registrado' : 'cargos registrados'}`;

        $('total-winnings').textContent = formatCurrency(winnings);
        $('avg-winnings').textContent = `Prom: ${formatCurrency(avgWithdrawal)}`;
        $('winnings-subtitle').textContent =
            withdrawalTxs.length > 0
                ? `En ${withdrawalTxs.length} ${withdrawalTxs.length === 1 ? 'payout' : 'payouts'} del periodo`
                : 'Sin retiros en este periodo';

        const netEl = $('net-profit');
        netEl.textContent = `${net > 0 ? '+' : ''}${formatCurrency(net)}`;
        netEl.className = `text-2xl sm:text-3xl font-semibold tracking-tight font-mono tabular-nums ${
            net > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : net < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-zinc-900 dark:text-zinc-50'
        }`;

        const roiEl = $('roi-percent');
        roiEl.textContent = `ROI: ${roi > 0 ? '+' : ''}${roi.toFixed(1)}%`;
        roiEl.className = `inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold font-mono tabular-nums border ${
            roi > 0
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                : roi < 0
                ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-black/[0.06] dark:border-white/[0.08]'
        }`;

        $('chart-delta-pill').textContent = `${filteredTrans.length} ${filteredTrans.length === 1 ? 'movimiento' : 'movimientos'}`;
        $('chart-subtitle').textContent =
            startDate && endDate
                ? `Periodo: ${formatShortDate(startDate)} – ${formatShortDate(endDate)}`
                : 'Curva neta de retiros menos gastos';

        renderTopFirms(filteredTrans);
        renderChart(filteredTrans);
    }

    function renderTopFirms(filteredTrans) {
        const firms = {};
        for (const t of filteredTrans) {
            const acc = accounts.find((a) => a.id === t.accountId);
            if (!acc) continue;
            const key = acc.firm;
            if (!firms[key]) firms[key] = { name: key, expenses: 0, winnings: 0, withdrawals: 0 };
            if (t.type === 'Gasto') firms[key].expenses += Number(t.amount) || 0;
            else if (t.type === 'Retiro') {
                firms[key].winnings += Number(t.amount) || 0;
                firms[key].withdrawals += 1;
            }
        }

        const firmList = Object.values(firms).map((f) => ({
            ...f,
            roi: f.expenses > 0 ? ((f.winnings - f.expenses) / f.expenses) * 100 : f.winnings > 0 ? 100 : 0,
        }));

        const renderList = (items, elementId, mode) => {
            const el = $(elementId);
            if (items.length === 0) {
                el.innerHTML = '<p class="text-xs text-zinc-400 dark:text-zinc-500 py-4 text-center">Sin datos en el periodo seleccionado.</p>';
                return;
            }

            const maxVal = Math.max(
                1,
                ...items.map((item) => (mode === 'roi' ? Math.abs(item.roi) : item.winnings))
            );

            el.innerHTML = items
                .map((f, idx) => {
                    const rawVal = mode === 'roi' ? f.roi : f.winnings;
                    const barPct = Math.max(6, Math.min(100, (Math.abs(rawVal) / maxVal) * 100));
                    const barColor =
                        mode === 'roi'
                            ? f.roi >= 0
                                ? 'bg-emerald-500/80'
                                : 'bg-rose-500/80'
                            : 'bg-brand-500/80';
                    const valueText =
                        mode === 'roi'
                            ? `${f.roi > 0 ? '+' : ''}${f.roi.toFixed(1)}%`
                            : formatCurrency(f.winnings);
                    const valueClass =
                        mode === 'roi'
                            ? f.roi >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            : 'text-zinc-900 dark:text-zinc-100';
                    const subText =
                        mode === 'roi'
                            ? `${formatCurrency(f.winnings)} retirado`
                            : `${f.withdrawals} ${f.withdrawals === 1 ? 'retiro' : 'retiros'}`;

                    return `
                        <div class="space-y-1.5">
                            <div class="flex items-center justify-between gap-3 text-xs">
                                <div class="flex items-center gap-2.5 min-w-0">
                                    <span class="w-5 h-5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 font-mono text-[10px] font-semibold flex items-center justify-center shrink-0">${idx + 1}</span>
                                    <span class="font-medium text-zinc-800 dark:text-zinc-100 truncate">${escapeHtml(f.name)}</span>
                                </div>
                                <div class="text-right shrink-0">
                                    <span class="font-mono tabular-nums font-semibold ${valueClass}">${valueText}</span>
                                    <span class="block text-[10px] text-zinc-400">${subText}</span>
                                </div>
                            </div>
                            <div class="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                                <div class="h-full rounded-full ${barColor}" style="width: ${barPct}%"></div>
                            </div>
                        </div>
                    `;
                })
                .join('');
        };

        renderList(
            [...firmList].sort((a, b) => b.roi - a.roi).slice(0, 4),
            'top-roi-list',
            'roi'
        );
        renderList(
            [...firmList].filter((f) => f.winnings > 0).sort((a, b) => b.winnings - a.winnings).slice(0, 4),
            'top-withdrawals-list',
            'withdrawals'
        );
    }

    function renderChart(filteredTrans = []) {
        const canvas = $('capitalChart');
        const emptyEl = $('chart-empty');
        if (!canvas || typeof Chart === 'undefined') return;

        const ctx = canvas.getContext('2d');
        const dark = isDarkMode();

        if (capitalChart) {
            capitalChart.destroy();
            capitalChart = null;
        }

        if (!filteredTrans.length) {
            emptyEl.classList.remove('hidden');
            return;
        }
        emptyEl.classList.add('hidden');

        // Agrupar por día para una curva más limpia y profesional
        const dailyMap = new Map();
        const sorted = [...filteredTrans].sort(
            (a, b) => (a.date || '').localeCompare(b.date || '') || a.id - b.id
        );
        for (const t of sorted) {
            const delta = t.type === 'Retiro' ? Number(t.amount) || 0 : -(Number(t.amount) || 0);
            dailyMap.set(t.date, (dailyMap.get(t.date) || 0) + delta);
        }

        const labels = [];
        const points = [];
        let running = 0;
        for (const [date, delta] of dailyMap.entries()) {
            running += delta;
            labels.push(formatShortDate(date));
            points.push(Math.round(running * 100) / 100);
        }

        // Si solo hay un día con movimientos, arrancamos desde 0 para mostrar la curva y el relleno
        if (labels.length === 1) {
            labels.unshift('Inicio');
            points.unshift(0);
        }

        const finalPositive = running >= 0;
        const strokeColor = finalPositive
            ? dark
                ? '#34d399'
                : '#059669'
            : dark
            ? '#fb7185'
            : '#e11d48';
        const gradTop = finalPositive
            ? dark
                ? 'rgba(52, 211, 153, 0.22)'
                : 'rgba(5, 150, 105, 0.18)'
            : dark
            ? 'rgba(251, 113, 133, 0.22)'
            : 'rgba(225, 29, 72, 0.16)';

        const gradient = ctx.createLinearGradient(0, 0, 0, 280);
        gradient.addColorStop(0, gradTop);
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');

        capitalChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels,
                datasets: [
                    {
                        label: 'P&L Acumulado',
                        data: points,
                        borderColor: strokeColor,
                        backgroundColor: gradient,
                        borderWidth: 2,
                        pointBackgroundColor: dark ? '#18181b' : '#ffffff',
                        pointBorderColor: strokeColor,
                        pointBorderWidth: 2,
                        pointRadius: points.length > 24 ? 0 : 3.5,
                        pointHoverRadius: 5,
                        fill: true,
                        tension: 0.3,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: {
                    duration: 240,
                    easing: 'easeOutQuart',
                },
                interaction: {
                    intersect: false,
                    mode: 'index',
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: dark ? '#27272a' : '#18181b',
                        titleColor: '#a1a1aa',
                        bodyColor: '#fafafa',
                        borderColor: dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)',
                        borderWidth: 1,
                        padding: 10,
                        cornerRadius: 8,
                        displayColors: false,
                        callbacks: {
                            label: (item) => formatCurrency(item.raw),
                        },
                    },
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: {
                            color: dark ? '#71717a' : '#a1a1aa',
                            font: { size: 10, family: "'JetBrains Mono', monospace" },
                            maxTicksLimit: 8,
                        },
                    },
                    y: {
                        grid: {
                            color: dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)',
                        },
                        border: { display: false },
                        ticks: {
                            color: dark ? '#71717a' : '#a1a1aa',
                            font: { size: 10, family: "'JetBrains Mono', monospace" },
                            callback: (v) => axisCurrencyFormatter.format(v),
                        },
                    },
                },
            },
        });
    }

    // --- BACKUP: EXPORT / IMPORT JSON & CSV ---
    function downloadBlob(content, filename, mimeType) {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function exportJSON() {
        const payload = {
            version: 2,
            exportedAt: new Date().toISOString(),
            accounts,
            transactions,
        };
        const stamp = toInputDate(new Date());
        downloadBlob(JSON.stringify(payload, null, 2), `trading-tracker-backup-${stamp}.json`, 'application/json');
        showToast('Backup JSON exportado.', 'success');
    }

    function handleImportJSON(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(String(reader.result));
                if (
                    !parsed ||
                    !Array.isArray(parsed.accounts) ||
                    !Array.isArray(parsed.transactions)
                ) {
                    throw new Error('Formato inválido');
                }

                const validAccounts = parsed.accounts.filter(
                    (a) => a && typeof a === 'object' && a.id !== undefined && typeof a.name === 'string' && typeof a.firm === 'string'
                );
                const validTx = parsed.transactions.filter(
                    (t) =>
                        t &&
                        typeof t === 'object' &&
                        t.id !== undefined &&
                        t.accountId !== undefined &&
                        (t.type === 'Retiro' || t.type === 'Gasto') &&
                        Number.isFinite(Number(t.amount))
                );

                askConfirm({
                    title: 'Importar backup JSON',
                    message: `Se reemplazarán tus datos actuales por ${validAccounts.length} cuenta(s) y ${validTx.length} movimiento(s) del archivo.`,
                    confirmText: 'Importar datos',
                    onConfirm: () => {
                        accounts = validAccounts;
                        transactions = validTx.map((t) => ({ ...t, amount: Number(t.amount) }));
                        persistAndRender();
                        showToast('Backup importado correctamente.', 'success');
                    },
                });
            } catch (_) {
                showToast('El archivo JSON no tiene un formato válido de Trading Tracker.', 'error');
            } finally {
                dom.importInput.value = '';
            }
        };
        reader.readAsText(file);
    }

    function exportCSV() {
        const list = getFilteredTransactions();
        if (list.length === 0) {
            showToast('No hay movimientos para exportar.', 'info');
            return;
        }
        const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const header = ['Fecha', 'Cuenta', 'Empresa', 'Tipo', 'Monto_USD', 'Nota'].join(',');
        const lines = list.map((t) => {
            const acc = accounts.find((a) => a.id === t.accountId);
            const signed = t.type === 'Retiro' ? Number(t.amount) : -Number(t.amount);
            return [
                esc(t.date),
                esc(acc ? acc.name : 'Cuenta eliminada'),
                esc(acc ? acc.firm : ''),
                esc(t.type),
                signed.toFixed(2),
                esc(t.note || ''),
            ].join(',');
        });
        const csv = '\uFEFF' + [header, ...lines].join('\n');
        const stamp = toInputDate(new Date());
        downloadBlob(csv, `trading-tracker-movimientos-${stamp}.csv`, 'text/csv;charset=utf-8;');
        showToast('Archivo CSV exportado.', 'success');
    }

    // --- EVENT BINDINGS ---
    function bindEvents() {
        // Navigation (desktop sidebar + mobile bottom bar)
        document.querySelectorAll('[data-nav]').forEach((btn) => {
            btn.addEventListener('click', () => showSection(btn.dataset.nav));
        });

        // Theme toggles
        document.querySelectorAll('[data-action="toggle-theme"]').forEach((btn) => {
            btn.addEventListener('click', toggleDarkMode);
        });

        // Primary actions
        $('btn-new-account').addEventListener('click', () => openAccountModal());
        $('btn-new-transaction-top').addEventListener('click', () => openTransactionModal());
        document.querySelectorAll('[data-action="open-new-account"]').forEach((btn) => {
            btn.addEventListener('click', () => openAccountModal());
        });

        // Backup buttons
        $('btn-export-json').addEventListener('click', exportJSON);
        $('btn-import-json').addEventListener('click', () => dom.importInput.click());
        $('btn-mobile-export').addEventListener('click', exportJSON);
        $('btn-mobile-import').addEventListener('click', () => dom.importInput.click());
        $('btn-export-csv').addEventListener('click', exportCSV);
        $('btn-export-csv-sidebar').addEventListener('click', exportCSV);
        dom.importInput.addEventListener('change', (e) => handleImportJSON(e.target.files[0]));

        // Forms
        $('form-account').addEventListener('submit', handleAccountSubmit);
        $('form-transaction').addEventListener('submit', handleTransactionSubmit);

        // Confirm modal accept
        $('confirm-accept-btn').addEventListener('click', () => {
            const fn = pendingConfirmAction;
            pendingConfirmAction = null;
            closeModal('modal-confirm');
            if (typeof fn === 'function') fn();
        });

        // Close modals via button or backdrop click
        document.querySelectorAll('[data-close-modal]').forEach((btn) => {
            btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
        });
        document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
            backdrop.addEventListener('click', (e) => {
                if (e.target === backdrop) closeModal(backdrop.id);
            });
        });

        // Escape closes active modal
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            const openModals = Array.from(document.querySelectorAll('.modal-backdrop:not(.hidden)'));
            if (openModals.length) closeModal(openModals[openModals.length - 1].id);
        });

        // Date range presets & inputs
        document.querySelectorAll('.range-btn').forEach((btn) => {
            btn.addEventListener('click', () => applyDateRange(btn.dataset.range));
        });
        const onManualDateChange = () => {
            document.querySelectorAll('.range-btn').forEach((b) => b.classList.remove('active'));
            renderDashboard();
        };
        dom.filterStart.addEventListener('change', onManualDateChange);
        dom.filterEnd.addEventListener('change', onManualDateChange);

        // Account filters & search
        document.querySelectorAll('.filter-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const { filterType, filterValue } = btn.dataset;
                document
                    .querySelectorAll(`.filter-btn[data-filter-type="${filterType}"]`)
                    .forEach((b) => b.classList.remove('active'));
                btn.classList.add('active');
                if (filterType === 'type') filters.accType = filterValue;
                if (filterType === 'status') filters.accStatus = filterValue;
                renderAccounts();
            });
        });
        dom.accountsSearch.addEventListener('input', (e) => {
            filters.accSearch = e.target.value;
            renderAccounts();
        });

        // Transaction filters & search
        document.querySelectorAll('.tx-filter-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.tx-filter-btn').forEach((b) => b.classList.remove('active'));
                btn.classList.add('active');
                filters.txType = btn.dataset.txType;
                renderTransactions();
            });
        });
        dom.txSearch.addEventListener('input', (e) => {
            filters.txSearch = e.target.value;
            renderTransactions();
        });

        // Event delegation for Accounts Table
        dom.accountsBody.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-action]');
            if (!btn) return;
            const id = Number(btn.dataset.id);
            const action = btn.dataset.action;
            if (action === 'add-tx') openTransactionModal({ accountId: id });
            if (action === 'edit-acc') openAccountModal(id);
            if (action === 'delete-acc') confirmDeleteAccount(id);
        });

        // Event delegation for Transactions Table
        dom.txBody.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-action]');
            if (!btn) return;
            const id = Number(btn.dataset.id);
            const action = btn.dataset.action;
            if (action === 'edit-tx') openTransactionModal({ txId: id });
            if (action === 'delete-tx') confirmDeleteTransaction(id);
        });
    }

    // --- INIT ---
    function init() {
        updateThemeIcons();
        applyChartThemeDefaults();
        bindEvents();
        applyDateRange('ytd');
        renderAll();
        showSection('dashboard');
    }

    init();
})();
