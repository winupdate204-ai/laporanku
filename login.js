document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    const pinInput = document.getElementById('pin');
    const errorMessage = document.getElementById('errorMessage');
    const submitBtn = loginForm.querySelector('button[type="submit"]');

    function setLoading(isLoading) {
        if (isLoading) {
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.dataset.origText = submitBtn.textContent;
                submitBtn.textContent = 'Memproses...';
            }
            pinInput.disabled = true;
        } else {
            if (submitBtn) {
                submitBtn.disabled = false;
                if (submitBtn.dataset.origText) submitBtn.textContent = submitBtn.dataset.origText;
            }
            pinInput.disabled = false;
        }
    }

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault(); // Mencegah form dari reloading halaman
        errorMessage.classList.add('hidden'); // Sembunyikan pesan error sebelumnya

        const enteredPin = pinInput.value;

        try {
            setLoading(true);
            // Ambil PIN yang benar dari database
            const { data, error } = await supa
                .from('app_config')
                .select('value')
                .eq('key', 'login_pin')
                .single();

            if (error || !data) {
                console.error('Error fetching PIN:', error);
                errorMessage.textContent = 'Gagal terhubung ke server. Coba lagi.';
                errorMessage.classList.remove('hidden');
                return;
            }

            const correctPin = data.value;

            if (enteredPin === correctPin) {
                // PIN benar, sekarang login ke Supabase secara diam-diam
                console.log('PIN benar. Mencoba login ke Supabase...');

                const { data: loginData, error: loginError } = await supa.auth.signInWithPassword({
                    email: 'fuad@gmail.com',
                    password: 'supa123',
                });

                if (loginError) {
                    console.error('Supabase login failed:', loginError);
                    errorMessage.textContent = 'Login internal gagal. Hubungi administrator.';
                    errorMessage.classList.remove('hidden');
                    return;
                }

                // Jika login Supabase berhasil, arahkan ke halaman utama
                console.log('Login Supabase berhasil. Mengarahkan ke index.html...');
                window.location.href = 'index.html';
                return;
            } else {
                // Jika PIN salah, tampilkan pesan error
                console.log('PIN salah.');
                errorMessage.textContent = 'PIN yang Anda masukkan salah.';
                errorMessage.classList.remove('hidden');
                pinInput.value = ''; // Kosongkan input
                pinInput.focus(); // Fokuskan kembali ke input
                return;
            }
        } catch (err) {
            console.error('Exception during login flow:', err);
            errorMessage.textContent = 'Terjadi kesalahan saat login. Cek koneksi dan coba lagi.';
            errorMessage.classList.remove('hidden');
        } finally {
            setLoading(false);
        }
    });
});
