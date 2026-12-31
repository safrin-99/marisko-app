import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, ArrowRight, ShieldCheck, RefreshCw, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { emailMasuk, loadProfile, signOutLocal } from '../lib/auth';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lupaSandiMsg, setLupaSandiMsg] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg('');
    setLupaSandiMsg('');

    if (!navigator.onLine) {
        setErrorMsg('Tidak ada koneksi internet. Cek WiFi Anda.');
        setIsLoading(false);
        return;
    }

    try {
      // SAKTI: Kata sandi dicek oleh Supabase Auth (tersimpan ter-hash), bukan dicocokkan di tabel
      const { data, error } = await supabase.auth.signInWithPassword({
        email: emailMasuk(email),
        password,
      });

      if (isAuthRetryableFetchError(error)) {
        setErrorMsg('Gagal terhubung ke server database.');
      } else if (error || !data?.user) {
        setErrorMsg('Email, nama pengguna, atau kata sandi salah.');
      } else {
        const profile = await loadProfile(data.user.id);

        if (!profile) {
          // Akun Auth tanpa profil (mis. daftar sendiri) tidak boleh masuk
          await signOutLocal();
          setErrorMsg('Email, nama pengguna, atau kata sandi salah.');
        } else {
          localStorage.setItem('isLoggedIn', 'true');

          setTimeout(() => {
            navigate('/dashboard');
          }, 800);
        }
      }
    } catch (err) {
      setErrorMsg('Gagal terhubung ke server database.');
    }
    
    setIsLoading(false);
  };

  const handleLupaSandi = (e) => {
      e.preventDefault();
      setLupaSandiMsg('Silakan hubungi IT Support (Admin Pusat) untuk mereset kata sandi Anda.');
      setErrorMsg('');
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-latar p-4 sm:p-6 relative">

      <div className="w-full max-w-5xl bg-white rounded-3xl shadow-2xl shadow-stone-950/10 overflow-hidden flex flex-col md:flex-row md:min-h-[560px] relative animate-page-in motion-reduce:animate-none">

          {/* SISI KIRI - BRANDING */}
          <div className="w-full md:w-[46%] bg-stone-900 p-10 lg:p-12 flex-col justify-between relative overflow-hidden hidden md:flex">
            <img src="/logo-192.png" alt="Logo Marisko Perkasa" width="112" height="112" className="w-28 h-28 rounded-full ring-3 ring-white" />
            <div>
              <p className="text-4xl lg:text-[44px] font-extrabold text-white tracking-[-0.03em] leading-[1.08] text-balance">Semua urusan dealer di satu tempat</p>
              <p className="text-stone-300 mt-5 text-[15px] leading-relaxed max-w-sm">Penjualan, dokumen, kwitansi, absensi, dan gaji CV. Marisko Perkasa.</p>
              <span aria-hidden="true" className="block mt-8 h-1.5 w-16 rounded-full bg-brand"></span>
            </div>
          </div>

          {/* SISI KANAN - FORM LOGIN */}
          <div className="w-full md:w-[54%] p-7 sm:p-10 lg:p-14 flex flex-col justify-center bg-white">

            <div className="text-center md:text-left mb-8">
              <div className="flex justify-center mb-6 md:hidden">
                <img src="/logo-192.png" alt="Logo Marisko Perkasa" width="88" height="88" className="w-22 h-22 rounded-full" />
              </div>
              <h2 className="text-2xl lg:text-[30px] font-extrabold text-stone-900 tracking-[-0.025em]">Masuk ke MARISKO.APP</h2>
              <p className="text-stone-600 mt-1 text-[15px]">Gunakan email atau nama pengguna, dan kata sandi Anda</p>
            </div>

            {errorMsg && (
              <div className="ui-alert-danger mb-6">
                <AlertCircle className="w-4 h-4 flex-shrink-0" /> {errorMsg}
              </div>
            )}

            {lupaSandiMsg && (
              <div className="ui-alert-neutral mb-6">
                <ShieldCheck className="w-4 h-4 flex-shrink-0 text-stone-500" /> {lupaSandiMsg}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-5">
              <div className="space-y-3">
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                    <Mail className="h-[18px] w-[18px] text-stone-400 group-focus-within:text-stone-900 transition-colors" />
                  </div>
                  <input
                    type="text"
                    autoCapitalize="none"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email atau Nama Pengguna"
                    aria-label="Email atau Nama Pengguna"
                    required
                    className="ui-input h-12 pl-11 pr-4"
                  />
                </div>

               <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                      <Lock className="h-[18px] w-[18px] text-stone-400 group-focus-within:text-stone-900 transition-colors" />
                    </div>

                    {/* PERBAIKAN: Gunakan variabel showPassword untuk menentukan tipe input */}
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Kata Sandi"
                      aria-label="Kata Sandi"
                      required
                      className="ui-input h-12 pl-11 pr-12"
                    />

                    <div className="absolute inset-y-0 right-0 pr-2 flex items-center">
                      {/* PERBAIKAN: Pastikan onClick memicu setShowPassword */}
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                        className="text-stone-500 hover:text-stone-900 hover:bg-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/45 p-2 rounded-md transition-colors"
                      >
                        {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                      </button>
                    </div>
                  </div>
                </div>

              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer group">
                  <input type="checkbox" className="w-4 h-4 rounded border-stone-300 accent-stone-900 cursor-pointer" />
                  <span className="text-sm text-stone-700 group-hover:text-stone-900 transition-colors">Ingat saya</span>
                </label>
                <button type="button" onClick={handleLupaSandi} className="text-sm font-medium text-stone-900 underline underline-offset-4 decoration-stone-300 hover:decoration-stone-900 transition-colors">Lupa sandi?</button>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className={`ui-btn-primary w-full h-12 mt-1 ${isLoading ? 'cursor-wait' : ''}`}
              >
                {isLoading ? (
                  <><RefreshCw className="w-[18px] h-[18px] animate-spin" /> Memverifikasi...</>
                ) : (
                  <>Masuk ke Sistem <ArrowRight className="w-[18px] h-[18px]" /></>
                )}
              </button>
            </form>
          </div>
      </div>

      {/* FOOTER COPYRIGHT */}
      <div className="mt-8 w-full text-center">
        <p className="text-xs font-medium text-stone-600">
          &copy; {new Date().getFullYear()} CV. Marisko Perkasa
        </p>
        <p className="text-xs text-stone-500 mt-0.5">
          Hak Cipta Dilindungi Undang-Undang.
        </p>
      </div>

    </div>
  );
}
