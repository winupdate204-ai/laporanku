# Web Laporan Sederhana — Publikasi Aman

Panduan singkat untuk mempublikasikan proyek ini ke GitHub Pages / Netlify tanpa mengekspos kunci Supabase.

1. Pastikan `supa/config.js` TIDAK ada di repo (masukkan ke `.gitignore`). Jika belum, tambahkan:
```
supa/config.js
```

2. Gunakan `public-ready/supa-config.example.js` sebagai referensi. Buat file `supa/config.js` lokal di mesin Anda (jangan commit):
```js
const SUPABASE_URL = 'https://your-project.supabase.co';
const SUPABASE_ANON_KEY = 'your_anon_key_here';
const supa = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
```

3. Deploy ke Netlify (recommended):
   - Buat repo di GitHub, push branch `public-ready` atau `main`.
   - Di Netlify, hubungkan repo dan pada **Site settings > Build & deploy > Environment** tambahkan:
     - SUPABASE_URL
     - SUPABASE_ANON_KEY
   - Netlify akan membangun dan menyajikan file statis.

4. Deploy ke GitHub Pages (alternatif):
   - Push branch berisi file statis (mis. `gh-pages`), aktifkan GitHub Pages di repo settings.
   - Anda masih harus menjaga kunci di lingkungan hosting (jika perlu, gunakan serverless untuk operasi sensitif).

5. Security & caching: file `netlify.toml` disertakan untuk menambahkan header keamanan dan cache untuk aset.

Jika Anda mau, saya bisa membuat PR/branch dan membersihkan repo (menghapus file kunci) lalu bantu langkah push ke GitHub.
