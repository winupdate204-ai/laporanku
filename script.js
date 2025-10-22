document.addEventListener('DOMContentLoaded', () => {
    // DEBUG: Wrap fetch to log requests to Supabase endpoints (temporary)
    try {
        const _originalFetch = window.fetch.bind(window);
        window.fetch = async (input, init) => {
            try {
                const url = typeof input === 'string' ? input : input.url;
                if (url && url.includes('.supabase.co')) {
                    console.info('[debug-fetch] request to supabase:', url, init && init.headers ? init.headers : 'no-headers');
                    const start = performance.now();
                    const res = await _originalFetch(input, init);
                    const duration = (performance.now() - start).toFixed(1);
                    console.info(`[debug-fetch] response ${res.status} (${duration}ms) content-type:`, res.headers.get('content-type'));
                    if (!res.ok) {
                        // try read body (may be JSON or text)
                        const text = await res.clone().text();
                        console.error('[debug-fetch] non-ok response body:', text);
                    }
                    return res;
                }
            } catch (err) {
                console.error('[debug-fetch] wrapper error:', err);
            }
            return _originalFetch(input, init);
        };
    } catch (err) {
        console.warn('Could not install debug fetch wrapper:', err);
    }
    // === ELEMEN PENTING ===
    const reportDateEl = document.getElementById('reportDate');
    const addExpenseBtn = document.getElementById('addExpenseBtn');
    const closeModalBtn = document.getElementById('closeModalBtn');
    const expenseModal = document.getElementById('expenseModal');
    const expenseForm = document.getElementById('expenseForm');
    const expenseTableBody = document.getElementById('expenseTableBody');
    const noExpenseMessage = document.getElementById('noExpenseMessage');
    const incomeInputs = document.querySelectorAll('.income-input');
    const addCategoryBtn = document.getElementById('addCategoryBtn');
    const expenseCategorySelect = document.getElementById('expenseCategory');

    // --- Helper: Notifikasi singkat dan detail error ---
    function showNotification(message, type = 'info', errorObj = null) {
        let container = document.getElementById('notificationContainer');
        if (!container) {
            container = document.createElement('div');
            container.id = 'notificationContainer';
            container.style.position = 'fixed';
            container.style.top = '16px';
            container.style.right = '16px';
            container.style.zIndex = 9999;
            document.body.appendChild(container);
        }

        const note = document.createElement('div');
        note.style.minWidth = '260px';
        note.style.marginBottom = '8px';
        note.style.padding = '10px 12px';
        note.style.borderRadius = '8px';
        note.style.boxShadow = '0 2px 6px rgba(0,0,0,0.12)';
        note.style.color = '#fff';
        note.style.fontSize = '13px';
        note.style.lineHeight = '1.2';

        if (type === 'error') {
            note.style.background = '#DC2626'; // red-600
        } else if (type === 'success') {
            note.style.background = '#16A34A'; // green-600
        } else {
            note.style.background = '#2563EB'; // blue-600
        }

        const text = document.createElement('div');
        text.textContent = message;
        note.appendChild(text);

        if (errorObj) {
            const detailBtn = document.createElement('button');
            detailBtn.textContent = 'Lihat detail';
            detailBtn.style.marginTop = '8px';
            detailBtn.style.background = 'rgba(255,255,255,0.12)';
            detailBtn.style.border = 'none';
            detailBtn.style.color = '#fff';
            detailBtn.style.padding = '6px 8px';
            detailBtn.style.borderRadius = '6px';
            detailBtn.style.cursor = 'pointer';
            detailBtn.addEventListener('click', () => showErrorDetails(errorObj));
            note.appendChild(detailBtn);
        }

        const closeBtn = document.createElement('button');
        closeBtn.textContent = '×';
        closeBtn.style.float = 'right';
        closeBtn.style.marginLeft = '8px';
        closeBtn.style.background = 'transparent';
        closeBtn.style.border = 'none';
        closeBtn.style.color = '#fff';
        closeBtn.style.fontSize = '16px';
        closeBtn.style.cursor = 'pointer';
        closeBtn.addEventListener('click', () => note.remove());
        note.appendChild(closeBtn);

        container.appendChild(note);

        // auto-dismiss untuk pesan non-error
        if (type !== 'error') {
            setTimeout(() => {
                note.remove();
            }, 5000);
        }
    }

    function showErrorDetails(err) {
        const overlay = document.createElement('div');
        overlay.style.position = 'fixed';
        overlay.style.top = '0';
        overlay.style.left = '0';
        overlay.style.width = '100%';
        overlay.style.height = '100%';
        overlay.style.background = 'rgba(0,0,0,0.6)';
        overlay.style.zIndex = 10000;

        const box = document.createElement('div');
        box.style.maxWidth = '900px';
        box.style.margin = '60px auto';
        box.style.background = '#fff';
        box.style.borderRadius = '8px';
        box.style.padding = '16px';
        box.style.overflow = 'auto';
        box.style.maxHeight = '80vh';

        const title = document.createElement('h3');
        title.textContent = 'Detail Error';
        title.style.marginTop = '0';
        box.appendChild(title);

        const pre = document.createElement('pre');
        pre.style.whiteSpace = 'pre-wrap';
        pre.style.wordBreak = 'break-word';
        pre.textContent = typeof err === 'string' ? err : JSON.stringify(err, null, 2);
        box.appendChild(pre);

        const close = document.createElement('button');
        close.textContent = 'Tutup';
        close.style.marginTop = '12px';
        close.style.padding = '8px 12px';
        close.style.border = 'none';
        close.style.background = '#111827';
        close.style.color = '#fff';
        close.style.borderRadius = '6px';
        close.style.cursor = 'pointer';
        close.addEventListener('click', () => overlay.remove());
        box.appendChild(close);

        overlay.appendChild(box);
        document.body.appendChild(overlay);
    }

    // --- Helper: pemeriksaan cepat untuk RLS/permission (dijalankan dari console)
    // Cara pakai: di console browser panggil `await window.checkRls('expenses')`
    window.checkRls = async function(tableName = 'expenses') {
        try {
            const { data, error } = await supa.from(tableName).select('id').limit(1);
            if (error) {
                showNotification(`RLS/permission check gagal pada tabel ${tableName}`, 'error', error);
                console.error('RLS check error:', error);
                return { data: null, error };
            }
            showNotification(`RLS check OK: select pada ${tableName} berhasil.`, 'success');
            console.log('RLS check data:', data);
            return { data, error: null };
        } catch (err) {
            showNotification(`RLS check exception: ${err.message || err}`, 'error', err);
            console.error('RLS check exception:', err);
            return { data: null, error: err };
        }
    };

    // === ELEMEN NAVIGASI & VIEW ===
    const navLinks = document.querySelectorAll('.nav-link');
    const views = document.querySelectorAll('.view-container');

    // === ELEMEN UNTUK LAPORAN ===
    const saveDailyBtn = document.getElementById('saveDailyBtn');
    const reportOutputEl = document.getElementById('reportOutput');
    const incomeSummaryOutputEl = document.getElementById('incomeSummaryOutput');

    // === ELEMEN TUTUP BUKU ===
    const startDateEl = document.getElementById('startDate');
    const endDateEl = document.getElementById('endDate');
    const tutupBukuBtn = document.getElementById('tutupBukuBtn');

    // === ELEMEN DASHBOARD ===
    const expenseChartCanvas = document.getElementById('expenseChart');
    const summaryChartCanvas = document.getElementById('summaryChart');
    let expenseChartInstance;
    let summaryChartInstance;
    const dashboardOverlayEl = document.getElementById('dashboardOverlay');

    // Overlay visibility uses opacity + pointer-events for smooth transitions
    function showDashboardLoading() {
        if (!dashboardOverlayEl) return;
        dashboardOverlayEl.classList.remove('opacity-0');
        dashboardOverlayEl.classList.add('opacity-100');
        dashboardOverlayEl.classList.remove('pointer-events-none');
        dashboardOverlayEl.setAttribute('aria-hidden', 'false');
    }

    function hideDashboardLoading() {
        if (!dashboardOverlayEl) return;
        dashboardOverlayEl.classList.remove('opacity-100');
        dashboardOverlayEl.classList.add('opacity-0');
        // after CSS fade duration, disable pointer events
        setTimeout(() => {
            if (dashboardOverlayEl) {
                dashboardOverlayEl.classList.add('pointer-events-none');
                dashboardOverlayEl.setAttribute('aria-hidden', 'true');
            }
        }, 320);
    }

    // Variabel untuk menyimpan tanggal yang sedang aktif
    let currentDate;

    // === FUNGSI NAVIGASI ===
    function showView(viewId) {
        views.forEach(view => {
            view.classList.add('hidden');
        });
        navLinks.forEach(link => {
            link.classList.remove('active');
        });

        const targetView = document.getElementById(viewId);
        const targetLink = document.querySelector(`[data-view="${viewId}"]`);

        if (targetView) {
            targetView.classList.remove('hidden');
        }
        if (targetLink) {
            targetLink.classList.add('active');
        }
    }

    // === FUNGSI MANAJEMEN KATEGORI ===

    async function loadCategories() {
        const { data, error } = await supa.from('categories').select('id, name').order('name');

        if (error) {
            console.error('Error loading categories:', error);
            alert('Gagal memuat kategori dari database.');
            return;
        }

        expenseCategorySelect.innerHTML = '';
        data.forEach(category => {
            const option = new Option(category.name, category.id);
            expenseCategorySelect.add(option);
        });
    }

    async function addNewCategory(newCategoryName) {
        const { data: { user } } = await supa.auth.getUser();
        if (!user) {
            alert('Anda harus login untuk menambahkan kategori.');
            return;
        }

        if (!newCategoryName || !newCategoryName.trim()) {
            alert('Nama kategori tidak boleh kosong.');
            return;
        }
        newCategoryName = newCategoryName.trim();

        const existingOptions = Array.from(expenseCategorySelect.options).map(opt => opt.text.toLowerCase());
        if (existingOptions.includes(newCategoryName.toLowerCase())) {
            alert('Kategori sudah ada.');
            return;
        }

        // Simpan ke database
        // CATATAN: Aksi ini akan gagal jika Anda menerapkan RLS yang melarang INSERT pada tabel kategori, yang mana lebih aman.
        // Kategori sebaiknya ditambahkan manual via dashboard Supabase.
        const { data, error } = await supa.from('categories').insert({ name: newCategoryName }).select().single();

        if (error) {
            console.error('Error adding new category:', error);
            alert('Gagal menambahkan kategori baru. Pastikan Anda memiliki izin.');
            return;
        }

        const option = new Option(data.name, data.id, true, true);
        expenseCategorySelect.add(option);
    }

    // === FUNGSI RENDER & UI ===

    function renderExpenseTable(expenses) {
        expenseTableBody.innerHTML = '';

        if (!expenses || expenses.length === 0) {
            updateNoExpenseMessage();
            return;
        }

        const groupedExpenses = expenses.reduce((acc, expense) => {
            const category = expense.category || 'Lain-lain';
            if (!acc[category]) {
                acc[category] = [];
            }
            acc[category].push(expense);
            return acc;
        }, {});

        Object.keys(groupedExpenses).sort().forEach(category => {
            const headerRow = document.createElement('tr');
            headerRow.classList.add('bg-gray-200', 'font-bold');
            headerRow.innerHTML = `<td colspan="9" class="p-2">${category}</td>`;
            expenseTableBody.appendChild(headerRow);

            groupedExpenses[category].forEach(data => {
                const total = data.price * data.qty;
                const newRow = document.createElement('tr');
                newRow.classList.add('border-b', 'hover:bg-gray-50');
                newRow.dataset.id = data.id;

                newRow.innerHTML = `
                    <td class="p-3">${data.date}</td>
                    <td class="p-3">${data.nota}</td>
                    <td class="p-3 font-medium">${data.type}</td>
                    <td class="p-3">${data.payment_method}</td>
                    <td class="p-3">${formatRupiah(data.price)}</td>
                    <td class="p-3">${data.qty}</td>
                    <td class="p-3">${data.unit}</td>
                    <td class="p-3 font-bold">${formatRupiah(total)}</td>
                    <td class="p-3 flex space-x-2">
                        <button class="edit-btn text-yellow-600 hover:text-yellow-700 font-bold">Edit</button>
                        <button class="delete-btn text-red-500 hover:text-red-700 font-bold">Hapus</button>
                    </td>
                `;
                expenseTableBody.appendChild(newRow);
            });
        });

        updateNoExpenseMessage();
    }

    const openModal = () => {
        expenseModal.classList.remove('hidden');
        setTimeout(() => expenseModal.classList.remove('opacity-0'), 10);
    };

    const closeModal = () => {
        expenseModal.classList.add('opacity-0');
        setTimeout(() => {
            expenseModal.classList.add('hidden');
            delete expenseForm.dataset.editingId;
            expenseForm.reset();
        }, 300);
    };
    
    async function initializeApp() {
        reportDateEl.valueAsDate = new Date();
        currentDate = reportDateEl.value;
        await loadCategories();
        await loadDataForDate(currentDate);
        await generateWeeklyReport(currentDate);
        await updateDashboard();
        showView('view-dashboard');
    }

    // === EVENT LISTENERS ===

    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const viewId = e.target.dataset.view;
            showView(viewId);
        });
    });

    addExpenseBtn.addEventListener('click', () => {
        delete expenseForm.dataset.editingId;
        expenseForm.reset();
        document.getElementById('expenseDate').value = currentDate;
        openModal();
    });

    closeModalBtn.addEventListener('click', closeModal);
    expenseModal.addEventListener('click', (e) => {
        if (e.target === expenseModal) closeModal();
    });

    addCategoryBtn.addEventListener('click', async () => {
        const newCategory = prompt('Masukkan nama kategori baru:');
        if (newCategory) {
            await addNewCategory(newCategory);
        }
    });

    reportDateEl.addEventListener('change', async (e) => {
        currentDate = e.target.value;
        await loadDataForDate(currentDate);
        await generateWeeklyReport(currentDate);
    });

    expenseForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const { data: { user } } = await supa.auth.getUser();
        if (!user) {
            alert('Anda harus login untuk menyimpan data.');
            return;
        }

        const formData = new FormData(expenseForm);
        const editingId = expenseForm.dataset.editingId ? Number(expenseForm.dataset.editingId) : null;
        const expenseDate = formData.get('expenseDate');

        const reportId = await ensureDailyReport(expenseDate, user.id);
        if (!reportId) {
            alert('Gagal memastikan adanya laporan harian. Tidak dapat menyimpan pengeluaran.');
            return;
        }

        const categoryId = parseInt(formData.get('expenseCategory'));
        if (isNaN(categoryId)) {
            alert('Kategori tidak valid. Harap pilih kategori dari daftar.');
            return;
        }

        // Jangan sertakan `id` dalam payload ketika membuat baris baru —
        // kolom `id` di-set oleh database sebagai identity (GENERATED ALWAYS).
        const basePayload = {
            report_id: reportId,
            user_id: user.id, // Tambahkan user_id
            date: expenseDate,
            nota: formData.get('expenseNota'),
            type: formData.get('expenseType'),
            category_id: categoryId,
            payment_method: formData.get('expensePaymentMethod'),
            price: parseFloat(formData.get('expensePrice')),
            qty: parseInt(formData.get('expenseQty')),
            unit: formData.get('expenseUnit'),
        };

        if (!basePayload.type || isNaN(basePayload.price) || isNaN(basePayload.qty) || basePayload.price <= 0 || basePayload.qty <= 0) {
            alert('Harap isi semua kolom yang wajib dan pastikan Harga serta Kuantitas adalah angka positif.');
            return;
        }

        let error = null;

        // Logging payload sebelum dikirim
        console.info('Expense payload (will send):', basePayload, editingId ? `(editing id=${editingId})` : '(new)');

        if (editingId) {
            // Jika sedang mengedit, lakukan UPDATE pada baris yang ada (tidak mengirimkan id ke INSERT)
            const result = await supa.from('expenses').update(basePayload).eq('id', editingId).eq('user_id', user.id).select().single();
            error = result.error;
            if (!error && result.data) {
                const saved = result.data;
                console.info('Expense updated (from server):', saved);
                showNotification(`Perubahan pengeluaran tersimpan (id=${saved.id}).`, 'success');
            }
        } else {
            // Jika membuat baru, gunakan INSERT tanpa id
            const result = await supa.from('expenses').insert(basePayload).select().single();
            error = result.error;
            if (!error && result.data) {
                const saved = result.data;
                console.info('Expense inserted (from server):', saved);
                // show more detailed confirmation with created_at if available
                const createdAt = saved.created_at || saved.inserted_at || null;
                showNotification(`Pengeluaran ditambahkan (id=${saved.id}${createdAt ? ', created: ' + createdAt : ''}).`, 'success');
            }
        }

        if (error) {
            console.error('Error saving expense:', JSON.stringify(error, null, 2));
            // Tampilkan notifikasi di UI dengan opsi lihat detail
            showNotification('Gagal menyimpan data pengeluaran. Klik "Lihat detail" untuk informasi lebih lanjut.', 'error', error);
        } else {
            await loadDataForDate(currentDate);
            await updateDashboard();
            closeModal();
        }
    });

    expenseTableBody.addEventListener('click', async (e) => {
        const row = e.target.closest('tr[data-id]');
        if (!row) return;

        const id = Number(row.dataset.id);
        const { data: { user } } = await supa.auth.getUser();
        if (!user) {
            alert('Anda harus login untuk mengubah data.');
            return;
        }

        if (e.target.classList.contains('delete-btn')) {
            if (confirm('Apakah Anda yakin ingin menghapus data ini?')) {
                const { error } = await supa.from('expenses').delete().eq('id', id).eq('user_id', user.id);

                if (error) {
                    console.error('Error deleting expense:', error);
                    alert('Gagal menghapus data.');
                } else {
                    await loadDataForDate(currentDate);
                    await updateDashboard();
                }
            }
        }

        if (e.target.classList.contains('edit-btn')) {
            const { data: expenseToEdit, error } = await supa.from('expenses').select('*').eq('id', id).eq('user_id', user.id).single();

            if (error) {
                console.error('Error fetching expense for edit:', error);
                alert('Gagal mengambil data untuk diedit.');
                return;
            }

            if (expenseToEdit) {
                expenseForm.dataset.editingId = expenseToEdit.id;
                document.getElementById('expenseDate').value = expenseToEdit.date;
                document.getElementById('expenseNota').value = expenseToEdit.nota;
                document.getElementById('expenseType').value = expenseToEdit.type;
                document.getElementById('expenseCategory').value = expenseToEdit.category_id;
                document.getElementById('expensePaymentMethod').value = expenseToEdit.payment_method;
                document.getElementById('expensePrice').value = expenseToEdit.price;
                document.getElementById('expenseQty').value = expenseToEdit.qty;
                document.getElementById('expenseUnit').value = expenseToEdit.unit;
                openModal();
            }
        }
    });

    incomeInputs.forEach(input => {
        input.addEventListener('input', (e) => {
            formatCurrencyInput(e.target);
            updateIncomeSummary();
        });
    });

    saveDailyBtn.addEventListener('click', async () => {
        await saveIncomeData();
        await generateWeeklyReport(currentDate);
        await updateDashboard();
        alert(`Data Pemasukan untuk tanggal ${currentDate} telah berhasil disimpan dan laporan diperbarui!`);
    });

    tutupBukuBtn.addEventListener('click', generatePdfReport);

    // === FUNGSI DATA & KALKULASI (ONLINE) ===

    async function ensureDailyReport(date, userId) {
        // Use maybeSingle to avoid PostgREST 406 when no rows exist
        let { data: report, error } = await supa.from('daily_reports').select('id').eq('report_date', date).eq('user_id', userId).maybeSingle();

        if (error) {
            console.error('Error checking for daily report:', error);
            return null;
        }

        if (!report) {
            const { data: newReport, error: insertError } = await supa.from('daily_reports').insert({ report_date: date, user_id: userId }).select('id').single();
            if (insertError) {
                console.error('Error creating new daily report:', insertError);
                return null;
            }
            return newReport.id;
        }

        return report.id;
    }

    async function getDailyData(date) {
        const { data: { user } } = await supa.auth.getUser();
        if (!user) return { income: {}, expenses: [] };

        // Use maybeSingle to avoid PostgREST 406 when no rows exist
        let { data: report, error: reportError } = await supa.from('daily_reports').select('*').eq('report_date', date).eq('user_id', user.id).maybeSingle();

        if (reportError) {
            console.error('Error fetching daily report:', reportError);
            return { income: {}, expenses: [] };
        }

        let expenses = [];
        if (report) {
            const { data: expenseData, error: expenseError } = await supa.from('expenses').select('*, categories(name)').eq('report_id', report.id).order('created_at');

            if (expenseError) {
                console.error('Error fetching expenses:', expenseError);
            } else {
                expenses = expenseData.map(exp => ({
                    ...exp,
                    category: exp.categories ? exp.categories.name : 'Lain-lain'
                }));
            }
        }

        return {
            income: report ? {
                tunaiDebit: report.income_tunai_debit,
                tunaiKredit: report.income_tunai_kredit,
                tunaiNote: report.income_tunai_note,
                qrisDebit: report.income_qris_debit,
                qrisKredit: report.income_qris_kredit,
                qrisNote: report.income_qris_note,
                transferDebit: report.income_transfer_debit,
                transferKredit: report.income_transfer_kredit,
                transferNote: report.income_transfer_note
            } : {},
            expenses: expenses
        };
    }

    async function saveIncomeData() {
        if (!currentDate) return;
        const { data: { user } } = await supa.auth.getUser();
        if (!user) {
            alert('Anda harus login untuk menyimpan data.');
            return;
        }

        const incomePayload = {
            report_date: currentDate,
            user_id: user.id, // Tambahkan user_id
            income_tunai_debit: parseCurrency(document.getElementById('incomeTunaiDebit').value),
            income_tunai_note: document.getElementById('incomeTunaiNote').value,
            income_tunai_kredit: parseCurrency(document.getElementById('incomeTunaiKredit').value),
            income_qris_debit: parseCurrency(document.getElementById('incomeQrisDebit').value),
            income_qris_note: document.getElementById('incomeQrisNote').value,
            income_qris_kredit: parseCurrency(document.getElementById('incomeQrisKredit').value),
            income_transfer_debit: parseCurrency(document.getElementById('incomeTransferDebit').value),
            income_transfer_note: document.getElementById('incomeTransferNote').value,
            income_transfer_kredit: parseCurrency(document.getElementById('incomeTransferKredit').value),
        };

        // Gunakan ensureDailyReport untuk mendapat report id yang valid,
        // lalu lakukan update pada record tersebut. Menghindari penggunaan
        // ON CONFLICT yang memerlukan unique constraint di DB.
        try {
            console.info('Income payload (will send):', incomePayload);
            const reportId = await ensureDailyReport(currentDate, user.id);
            if (!reportId) {
                console.error('Tidak dapat memastikan atau membuat daily_report sebelum menyimpan income.');
                showNotification('Gagal menyimpan pemasukan: tidak dapat membuat laporan harian.', 'error');
                return;
            }

            // Hanya update kolom income (jangan ubah report_date/user_id yang menjadi kunci semantik)
            const updatePayload = {
                income_tunai_debit: incomePayload.income_tunai_debit,
                income_tunai_note: incomePayload.income_tunai_note,
                income_tunai_kredit: incomePayload.income_tunai_kredit,
                income_qris_debit: incomePayload.income_qris_debit,
                income_qris_note: incomePayload.income_qris_note,
                income_qris_kredit: incomePayload.income_qris_kredit,
                income_transfer_debit: incomePayload.income_transfer_debit,
                income_transfer_note: incomePayload.income_transfer_note,
                income_transfer_kredit: incomePayload.income_transfer_kredit,
            };

            const { data: updatedRow, error: updateError } = await supa.from('daily_reports').update(updatePayload).eq('id', reportId).eq('user_id', user.id).select().single();
            if (updateError) {
                console.error('Error saving income data (update):', updateError);
                showNotification('Gagal menyimpan data pemasukan. Lihat detail.', 'error', updateError);
            } else {
                console.info('Daily report updated (from server):', updatedRow);
                const updatedAt = updatedRow.updated_at || updatedRow.created_at || null;
                showNotification(`Pemasukan tersimpan (id=${updatedRow.id}${updatedAt ? ', updated: ' + updatedAt : ''}).`, 'success');
            }
        } catch (err) {
            console.error('Exception while saving income data:', err);
            showNotification('Terjadi kesalahan saat menyimpan pemasukan. Lihat konsol untuk detail.', 'error', err);
        }
    }

    async function loadDataForDate(date) {
        const data = await getDailyData(date);
        
        document.getElementById('incomeTunaiDebit').value = data.income.tunaiDebit ? formatRupiah(data.income.tunaiDebit) : '';
        document.getElementById('incomeTunaiKredit').value = data.income.tunaiKredit ? formatRupiah(data.income.tunaiKredit) : '';
        document.getElementById('incomeTunaiNote').value = data.income.tunaiNote || '';
        document.getElementById('incomeQrisDebit').value = data.income.qrisDebit ? formatRupiah(data.income.qrisDebit) : '';
        document.getElementById('incomeQrisKredit').value = data.income.qrisKredit ? formatRupiah(data.income.qrisKredit) : '';
        document.getElementById('incomeQrisNote').value = data.income.qrisNote || '';
        document.getElementById('incomeTransferDebit').value = data.income.transferDebit ? formatRupiah(data.income.transferDebit) : '';
        document.getElementById('incomeTransferKredit').value = data.income.transferKredit ? formatRupiah(data.income.transferKredit) : '';
        document.getElementById('incomeTransferNote').value = data.income.transferNote || '';
        
        incomeInputs.forEach(input => formatCurrencyInput(input));
        
        renderExpenseTable(data.expenses);
        
        document.getElementById('expenseDate').value = date;
        updateIncomeSummary();
    }

    function formatCurrencyInput(input) {
        let cursorPosition = input.selectionStart;
        const originalLength = input.value.length;
        let rawValue = input.value.replace(/[^0-9]/g, '');
        if (rawValue === '') {
            input.value = '';
            return;
        }
        const formattedValue = `Rp ${parseInt(rawValue).toLocaleString('id-ID')}`;
        input.value = formattedValue;
        const newLength = input.value.length;
        cursorPosition += (newLength - originalLength);
        if (cursorPosition < 3) cursorPosition = 3;
        input.setSelectionRange(cursorPosition, cursorPosition);
    }

    function parseCurrency(value) {
        if (value === null || value === undefined || value === '') return 0;
        if (typeof value === 'number') return value;
        const cleaned = String(value).replace(/Rp/gi, '').replace(/\s+/g, '').replace(/\./g, '').replace(/,/g, '.').replace(/[^0-9.\-]/g, '');
        return parseFloat(cleaned) || 0;
    }

    function formatRupiah(angka) {
        return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(angka);
    }

    function updateIncomeSummary() {
        const tunaiDebit = parseCurrency(document.getElementById('incomeTunaiDebit').value);
        const tunaiKredit = parseCurrency(document.getElementById('incomeTunaiKredit').value);
        const qrisDebit = parseCurrency(document.getElementById('incomeQrisDebit').value);
        const qrisKredit = parseCurrency(document.getElementById('incomeQrisKredit').value);
        const transferDebit = parseCurrency(document.getElementById('incomeTransferDebit').value);
        const transferKredit = parseCurrency(document.getElementById('incomeTransferKredit').value);
        const tunaiTotal = tunaiDebit - tunaiKredit;
        const qrisTotal = qrisDebit - qrisKredit;
        const transferTotal = transferDebit - transferKredit;
        const grandTotal = tunaiTotal + qrisTotal + transferTotal;
        const summaryHTML = `
            <table class="w-full text-left text-sm">
                <thead class="bg-gray-50"><tr><th class="p-2 font-semibold">Metode</th><th class="p-2 font-semibold">Total Bersih</th></tr></thead>
                <tbody>
                    <tr class="border-b"><td class="p-2">Tunai</td><td class="p-2">${formatRupiah(tunaiTotal)}</td></tr>
                    <tr class="border-b"><td class="p-2">QRIS</td><td class="p-2">${formatRupiah(qrisTotal)}</td></tr>
                    <tr class="border-b"><td class="p-2">Transfer</td><td class="p-2">${formatRupiah(transferTotal)}</td></tr>
                </tbody>
                <tfoot class="bg-gray-100 font-bold"><tr><td class="p-2">Total Pemasukan Bersih</td><td class="p-2 text-lg text-green-700">${formatRupiah(grandTotal)}</td></tr></tfoot>
            </table>`;
        incomeSummaryOutputEl.innerHTML = summaryHTML;
    }
    
    function updateNoExpenseMessage() {
        noExpenseMessage.style.display = expenseTableBody.children.length > 0 ? 'none' : 'block';
    }

    // === FUNGSI LAPORAN MINGGUAN ===

    async function generateWeeklyReport(selectedDate) {
        const week = getWeekDays(selectedDate);
        let weeklyTotalIncome = 0;
        let weeklyTotalExpense = 0;
        let tableRowsHTML = '';
        let hasAnyData = false;
        let dayCounter = 1;

        for (const day of week) {
            const dateString = toLocalISO(day);
            const dayData = await getDailyData(dateString);
            let dailyTransactions = [];
            let isFirstTransactionOfDay = true;

            const incomeMethods = [
                { name: 'Tunai', value: parseCurrency(dayData.income.tunaiDebit), note: dayData.income.tunaiNote },
                { name: 'QRIS', value: parseCurrency(dayData.income.qrisDebit), note: dayData.income.qrisNote },
                { name: 'Transfer', value: parseCurrency(dayData.income.transferDebit), note: dayData.income.transferNote },
            ];

            incomeMethods.forEach(item => {
                if (item.value > 0) {
                    dailyTransactions.push({
                        number: isFirstTransactionOfDay ? dayCounter : '',
                        description: item.name,
                        debit: item.value,
                        kredit: 0,
                        note: item.note || 'Pemasukan'
                    });
                    isFirstTransactionOfDay = false;
                    weeklyTotalIncome += item.value;
                }
            });

            const creditMethods = [
                { name: 'Tunai', value: parseCurrency(dayData.income.tunaiKredit), note: dayData.income.tunaiNote },
                { name: 'QRIS', value: parseCurrency(dayData.income.qrisKredit), note: dayData.income.qrisNote },
                { name: 'Transfer', value: parseCurrency(dayData.income.transferKredit), note: dayData.income.transferNote },
            ];

            creditMethods.forEach(item => {
                if (item.value > 0) {
                    dailyTransactions.push({
                        number: '',
                        description: `${item.name} (Kredit)`,
                        debit: 0,
                        kredit: item.value,
                        note: item.note || 'Kredit dari pemasukan'
                    });
                    weeklyTotalExpense += item.value;
                }
            });

            dayData.expenses.forEach(expense => {
                const expenseTotal = expense.price * expense.qty;
                dailyTransactions.push({
                    number: isFirstTransactionOfDay ? dayCounter : '',
                    description: expense.type,
                    debit: 0,
                    kredit: expenseTotal, 
                    note: `Nota: ${expense.nota}, Kat: ${expense.category}, Bayar: ${expense.payment_method}`
                });
                isFirstTransactionOfDay = false;
                weeklyTotalExpense += expenseTotal;
            });

            if (dailyTransactions.length > 0) {
                hasAnyData = true;
                tableRowsHTML += `<tr class="bg-gray-200 font-bold"><td colspan="6" class="p-2">${formatDate(day)}</td></tr>`;
                
                dailyTransactions.forEach(trx => {
                    tableRowsHTML += `
                        <tr class="border-b">
                            <td class="p-3" colspan="1"></td>
                            <td class="p-3">${trx.number}</td>
                            <td class="p-3">${trx.description}</td>
                            <td class="p-3 text-green-700">${trx.debit > 0 ? formatRupiah(trx.debit) : '-' }</td>
                            <td class="p-3 text-red-700">${trx.kredit > 0 ? formatRupiah(trx.kredit) : '-' }</td>
                            <td class="p-3 text-sm text-gray-600">${trx.note}</td>
                        </tr>
                    `;
                });
                dayCounter++;
            }
        }

        const weeklyBalance = weeklyTotalIncome - weeklyTotalExpense;

        const reportHTML = `
            <table class="w-full text-left mt-4 text-sm">
                <thead class="bg-gray-50"><tr><th class="p-3 font-semibold">Tanggal</th><th class="p-3 font-semibold w-12">No.</th><th class="p-3 font-semibold">Keterangan</th><th class="p-3 font-semibold">Debit</th><th class="p-3 font-semibold">Kredit</th><th class="p-3 font-semibold">Catatan</th></tr></thead>
                <tbody>
                    ${hasAnyData ? tableRowsHTML : `<tr><td colspan="6" class="text-center p-8 text-gray-500">Tidak ada data untuk minggu ini.</td></tr>`}
                </tbody>
                <tfoot class="bg-gray-100 font-bold"><tr><td class="p-3" colspan="3">Total Mingguan</td><td class="p-3 text-green-800">${formatRupiah(weeklyTotalIncome)}</td><td class="p-3 text-red-800">${formatRupiah(weeklyTotalExpense)}</td><td class="p-3 text-blue-800 text-base">${formatRupiah(weeklyBalance)}</td></tr></tfoot>
            </table>
        `;

        reportOutputEl.innerHTML = reportHTML;
    }

    // === FUNGSI TUTUP BUKU ===

    async function generatePdfReport() {
        const startDate = startDateEl.value;
        const endDate = endDateEl.value;

        if (!startDate || !endDate) {
            alert('Harap pilih tanggal mulai dan tanggal akhir.');
            return;
        }

        if (new Date(startDate) > new Date(endDate)) {
            alert('Tanggal mulai tidak boleh lebih besar dari tanggal akhir.');
            return;
        }

        if (!confirm(`Anda akan membuat laporan PDF dari ${startDate} hingga ${endDate}. Proses ini tidak akan menghapus data. Lanjutkan?`)) {
            return;
        }

        let allData = [];
        let current = new Date(startDate + 'T00:00:00');
        let end = new Date(endDate + 'T00:00:00');

        while (current <= end) {
            const dateString = toLocalISO(current);
            const dayData = await getDailyData(dateString);
            if (dayData.income.tunaiDebit || (dayData.expenses && dayData.expenses.length > 0)) {
                allData.push({ date: dateString, ...dayData });
            }
            current.setDate(current.getDate() + 1);
        }

        if (allData.length === 0) {
            alert('Tidak ada data untuk dilaporkan pada rentang tanggal yang dipilih.');
            return;
        }

        const reportHtml = generateReportHtml(allData, startDate, endDate);
        const printWindow = window.open('', '_blank');
        printWindow.document.write(reportHtml);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
            printWindow.print();
        }, 500);
    }

    function generateReportHtml(allData, startDate, endDate) {
        let totalIncome = 0;
        let totalExpense = 0;
        let dailyHtml = '';

        allData.forEach(dayData => {
            let dailyIncome = (dayData.income.tunaiDebit || 0) + (dayData.income.qrisDebit || 0) + (dayData.income.transferDebit || 0);
            let dailyCredit = (dayData.income.tunaiKredit || 0) + (dayData.income.qrisKredit || 0) + (dayData.income.transferKredit || 0);
            let dailyExpense = (dayData.expenses || []).reduce((sum, exp) => sum + (exp.price * exp.qty), 0);
            
            totalIncome += dailyIncome;
            totalExpense += dailyExpense + dailyCredit;

            dailyHtml += `
                <div style="margin-bottom: 20px; page-break-inside: avoid;">
                    <h3 style="font-size: 14px; font-weight: bold; background-color: #E5E7EB; padding: 8px; border: 1px solid #D1D5DB;">${formatDate(new Date(dayData.date + 'T00:00:00'))}</h3>
                    
                    <h4 style="font-size: 12px; font-weight: bold; margin-top: 10px; margin-bottom: 5px;">Pemasukan</h4>
                    <table style="width: 100%; border-collapse: collapse; font-size: 10px;">
                        <thead style="background-color: #F9FAFB;">
                            <tr>
                                <th style="border: 1px solid #D1D5DB; padding: 5px; text-align: left;">Metode</th>
                                <th style="border: 1px solid #D1D5DB; padding: 5px; text-align: left;">Debit</th>
                                <th style="border: 1px solid #D1D5DB; padding: 5px; text-align: left;">Kredit</th>
                                <th style="border: 1px solid #D1D5DB; padding: 5px; text-align: left;">Catatan</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td style="border: 1px solid #D1D5DB; padding: 5px;">Tunai</td>
                                <td style="border: 1px solid #D1D5DB; padding: 5px;">${formatRupiah(dayData.income.tunaiDebit || 0)}</td>
                                <td style="border: 1px solid #D1D5DB; padding: 5px;">${formatRupiah(dayData.income.tunaiKredit || 0)}</td>
                                <td style="border: 1px solid #D1D5DB; padding: 5px;">${dayData.income.tunaiNote || ''}</td>
                            </tr>
                            <tr>
                                <td style="border: 1px solid #D1D5DB; padding: 5px;">QRIS</td>
                                <td style="border: 1px solid #D1D5DB; padding: 5px;">${formatRupiah(dayData.income.qrisDebit || 0)}</td>
                                <td style="border: 1px solid #D1D5DB; padding: 5px;">${formatRupiah(dayData.income.qrisKredit || 0)}</td>
                                <td style="border: 1px solid #D1D5DB; padding: 5px;">${dayData.income.qrisNote || ''}</td>
                            </tr>
                            <tr>
                                <td style="border: 1px solid #D1D5DB; padding: 5px;">Transfer</td>
                                <td style="border: 1px solid #D1D5DB; padding: 5px;">${formatRupiah(dayData.income.transferDebit || 0)}</td>
                                <td style="border: 1px solid #D1D5DB; padding: 5px;">${formatRupiah(dayData.income.transferKredit || 0)}</td>
                                <td style="border: 1px solid #D1D5DB; padding: 5px;">${dayData.income.transferNote || ''}</td>
                            </tr>
                        </tbody>
                    </table>

                    <h4 style="font-size: 12px; font-weight: bold; margin-top: 10px; margin-bottom: 5px;">Pengeluaran</h4>
                    <table style="width: 100%; border-collapse: collapse; font-size: 10px;">
                        <thead style="background-color: #F9FAFB;">
                            <tr>
                                <th style="border: 1px solid #D1D5DB; padding: 5px; text-align: left;">Jenis</th>
                                <th style="border: 1px solid #D1D5DB; padding: 5px; text-align: left;">Kategori</th>
                                <th style="border: 1px solid #D1D5DB; padding: 5px; text-align: left;">Pembayaran</th>
                                <th style="border: 1px solid #D1D5DB; padding: 5px; text-align: left;">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${(dayData.expenses && dayData.expenses.length > 0) ? dayData.expenses.map(exp => `
                                <tr>
                                    <td style="border: 1px solid #D1D5DB; padding: 5px;">${exp.type}</td>
                                    <td style="border: 1px solid #D1D5DB; padding: 5px;">${exp.category}</td>
                                    <td style="border: 1px solid #D1D5DB; padding: 5px;">${exp.payment_method || exp.paymentMethod || ''}</td>
                                    <td style="border: 1px solid #D1D5DB; padding: 5px;">${formatRupiah((exp.price || 0) * (exp.qty || 0))}</td>
                                </tr>
                            `).join('') : '<tr><td colspan="4" style="border: 1px solid #D1D5DB; padding: 5px; text-align: center;">Tidak ada pengeluaran</td></tr>'}
                        </tbody>
                    </table>
                </div>
            `;
        });

        const netTotal = totalIncome - totalExpense;

        return `
        <!DOCTYPE html>
        <html lang="id">
        <head>
            <meta charset="UTF-8">
            <title>Laporan Keuangan Periode ${startDate} - ${endDate}</title>
            <style>
                body { font-family: Arial, sans-serif; color: #111827; }
                h1 { text-align: center; font-size: 24px; }
                h2 { text-align: center; font-size: 16px; margin-bottom: 20px; font-weight: normal; }
                h3 { font-size: 14px; font-weight: bold; background-color: #E5E7EB; padding: 8px; border: 1px solid #D1D5DB; }
                h4 { font-size: 12px; font-weight: bold; margin-top: 10px; margin-bottom: 5px; }
                table { width: 100%; border-collapse: collapse; font-size: 10px; }
                th, td { border: 1px solid #D1D5DB; padding: 5px; text-align: left; }
                thead { background-color: #F9FAFB; }
                .summary-box { margin-bottom: 20px; font-size: 14px; padding: 10px; border: 1px solid #D1D5DB; }
                .day-section { margin-bottom: 20px; page-break-inside: avoid; }
                @media print {
                    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            </style>
        </head>
        <body>
            <h1>Laporan Keuangan</h1>
            <h2>Periode: ${startDate} hingga ${endDate}</h2>
            
            <div class="summary-box">
                <p><strong>Total Pemasukan:</strong> ${formatRupiah(totalIncome)}</p>
                <p><strong>Total Pengeluaran:</strong> ${formatRupiah(totalExpense)}</p>
                <p style="font-size: 16px; font-weight: bold; margin-top: 10px;"><strong>Laba / Rugi Bersih:</strong> ${formatRupiah(netTotal)}</p>
            </div>

            ${dailyHtml}
        </body>
        </html>
    `;
    }

    async function updateDashboard() {
        if (expenseChartInstance) expenseChartInstance.destroy();
        if (summaryChartInstance) summaryChartInstance.destroy();

        const { data: { user } } = await supa.auth.getUser();
        if (!user) return;

        try {
            showDashboardLoading();
            // 1. Ambil semua laporan dan pengeluaran untuk pengguna yang login
            const { data: reports, error: reportsError } = await supa.from('daily_reports').select('*').eq('user_id', user.id);
            const { data: expenses, error: expensesError } = await supa.from('expenses').select('*, categories(name)').eq('user_id', user.id);

            if (reportsError || expensesError) {
                console.error('Error fetching data for dashboard:', JSON.stringify(reportsError || expensesError, null, 2));
                // If our debug fetch wrapper captured raw response, include it in the notification details
                const debug = window.__supabaseLastFailed || null;
                showNotification('Gagal memuat data dashboard (406/Not Acceptable). Klik lihat detail untuk header/body response (jika tersedia).', 'error', debug || (reportsError || expensesError));
                return;
            }

        if (reportsError || expensesError) {
            console.error('Error fetching data for dashboard:', JSON.stringify(reportsError || expensesError, null, 2));
            alert('Gagal memuat data untuk dashboard. Cek konsol developer untuk detail.');
            return;
        }

        let totalIncome = 0;
        let totalExpense = 0;
        const expenseByCategory = {};

        // 2. Kalkulasi total pemasukan dan pengeluaran dari tabel daily_reports
        reports.forEach(report => {
            totalIncome += (report.income_tunai_debit || 0) + (report.income_qris_debit || 0) + (report.income_transfer_debit || 0);
            totalExpense += (report.income_tunai_kredit || 0) + (report.income_qris_kredit || 0) + (report.income_transfer_kredit || 0);
        });

        // 3. Kalkulasi total pengeluaran per kategori dari tabel expenses
        expenses.forEach(expense => {
            const expenseTotal = expense.price * expense.qty;
            totalExpense += expenseTotal;
            const categoryName = (expense.categories && expense.categories.name) ? expense.categories.name : 'Lain-lain';
            expenseByCategory[categoryName] = (expenseByCategory[categoryName] || 0) + expenseTotal;
        });

        // 4. Render grafik
        const categoryLabels = Object.keys(expenseByCategory);
        const categoryData = Object.values(expenseByCategory);

            // track readiness of charts (we'll hide overlay only after both finish animation)
            let expenseChartReady = false;
            let summaryChartReady = false;

            const checkAndHideOverlay = () => {
                if (expenseChartReady && summaryChartReady) {
                    hideDashboardLoading();
                }
            };

            if (expenseChartCanvas) {
                expenseChartInstance = new Chart(expenseChartCanvas, {
                    type: 'doughnut',
                    data: {
                        labels: categoryLabels,
                        datasets: [{
                            label: 'Pengeluaran per Kategori',
                            data: categoryData,
                            backgroundColor: ['#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF', '#FF9F40'],
                        }]
                    },
                    options: {
                        animation: {
                            duration: 600,
                            onComplete: function() {
                                expenseChartReady = true;
                                checkAndHideOverlay();
                            }
                        }
                    }
                });
            } else {
                expenseChartReady = true;
            }

            if (summaryChartCanvas) {
                summaryChartInstance = new Chart(summaryChartCanvas, {
                    type: 'bar',
                    data: {
                        labels: ['Total Pemasukan', 'Total Pengeluaran'],
                        datasets: [{
                            label: 'Ringkasan Keuangan',
                            data: [totalIncome, totalExpense],
                            backgroundColor: ['#36A2EB', '#FF6384'],
                        }]
                    },
                    options: {
                        animation: {
                            duration: 600,
                            onComplete: function() {
                                summaryChartReady = true;
                                checkAndHideOverlay();
                            }
                        },
                        scales: {
                            y: {
                                beginAtZero: true
                            }
                        }
                    }
                });
            } else {
                summaryChartReady = true;
            }

            // fallback: if animations/onComplete don't fire, ensure overlay hides after 3s
            setTimeout(() => {
                expenseChartReady = true;
                summaryChartReady = true;
                checkAndHideOverlay();
            }, 3000);
        } catch (err) {
            console.error('Error updating dashboard:', err);
            // ensure overlay removed on error so UI isn't blocked
            hideDashboardLoading();
        }
    }

    function getWeekDays(dateString) {
        const date = new Date(`${dateString}T00:00:00`);
        const dayOfWeek = date.getDay();
        const diff = date.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
        const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        monday.setDate(diff);
        const week = [];
        for (let i = 0; i < 7; i++) {
            const nextDay = new Date(monday);
            nextDay.setDate(monday.getDate() + i);
            week.push(nextDay);
        }
        return week;
    }

    function toLocalISO(d) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${dd}`;
    }

    function formatDate(date) {
        return new Intl.DateTimeFormat('id-ID', { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' }).format(date);
    }

    initializeApp();
});

// Debug UI removed per user request

async function generateDummyData() {
    const { data: { user } } = await supa.auth.getUser();
    if (!user) {
        alert("Anda harus login untuk membuat data dummy.");
        return;
    }

    console.log("Membuat data dummy untuk 7 hari terakhir di Supabase...");

    const { data: categories, error: catError } = await supa.from('categories').select('id, name');
    if (catError) {
        console.error("Gagal mengambil kategori untuk data dummy:", catError);
        return;
    }
    const categoryMap = categories.reduce((acc, cat) => {
        acc[cat.name] = cat.id;
        return acc;
    }, {});

    const paymentMethods = ['Tunai', 'QRIS', 'Transfer'];
    const expenseTypes = ['Bawang Merah', 'Listrik', 'Gaji Amir', 'Iklan Instagram', 'Plastik', 'Sewa', 'Gas'];

    function getRandomInt(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        const dateString = toLocalISO(date);

        const reportPayload = {
            report_date: dateString,
            user_id: user.id, // Tambahkan user_id
            income_tunai_debit: getRandomInt(10, 50) * 10000,
            income_tunai_kredit: getRandomInt(0, 5) * 10000,
            income_tunai_note: 'Pemasukan tunai harian',
            income_qris_debit: getRandomInt(5, 60) * 10000,
            income_transfer_debit: getRandomInt(0, 20) * 10000,
        };
        const { data: report, error: reportError } = await supa.from('daily_reports').upsert(reportPayload, { onConflict: 'report_date,user_id' }).select().single();
        
        if (reportError) {
            console.error(`Gagal membuat laporan untuk tanggal ${dateString}:`, reportError);
            continue;
        }

        const numExpenses = getRandomInt(1, 4);
        const expensesPayload = [];
        for (let j = 0; j < numExpenses; j++) {
            const categoryName = Object.keys(categoryMap)[getRandomInt(0, Object.keys(categoryMap).length - 1)];
            expensesPayload.push({
                report_id: report.id,
                user_id: user.id, // Tambahkan user_id
                date: dateString,
                nota: String(getRandomInt(100, 999)),
                type: expenseTypes[getRandomInt(0, expenseTypes.length - 1)],
                category_id: categoryMap[categoryName],
                payment_method: paymentMethods[getRandomInt(0, paymentMethods.length - 1)],
                price: getRandomInt(1, 20) * 5000,
                qty: getRandomInt(1, 5),
                unit: 'pcs'
            });
        }

        if (expensesPayload.length > 0) {
            const { error: expenseError } = await supa.from('expenses').insert(expensesPayload);
            if (expenseError) {
                console.error(`Gagal menyimpan pengeluaran untuk tanggal ${dateString}:`, expenseError);
            }
        }
    }

    console.log("Data dummy berhasil dibuat. Silakan muat ulang halaman.");
    alert("Data dummy untuk 7 hari terakhir telah dibuat di Supabase. Silakan muat ulang halaman Anda.");
}
