import React, { useState } from 'react';
import { UserPlus, User, Mail, KeyRound, Phone, ArrowLeft, BadgeCheck } from 'lucide-react';
import api from '../api/client.js';
import Toast from '../components/Toast';

const ROLES = [
  { value: 'admin', label: 'Admin / Owner' },
  { value: 'biller', label: 'Biller (POS)' },
  { value: 'warehouse', label: 'Warehouse Manager' },
  { value: 'delivery', label: 'Delivery Rider' }
];

export default function AdminRegister({ onBack, onSuccess }) {
  const [form, setForm] = useState({ name: '', email: '', username: '', password: '', confirmPassword: '', role: 'biller', phone: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const validate = () => {
    if (!form.name.trim()) return 'Full name is required';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return 'Please enter a valid email address';
    if (!form.username.trim()) return 'Username is required';
    if (form.password.length < 6) return 'Password must be at least 6 characters';
    if (form.password !== form.confirmPassword) return 'Passwords do not match';
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      setToast({ type: 'error', message: validationError });
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/register', {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        username: form.username.trim().toLowerCase(),
        password: form.password,
        role: form.role,
        phone: form.phone.trim()
      });

      if (res.data.success) {
        setToast({ type: 'success', message: 'Account registered successfully! You can now sign in.' });
        setTimeout(() => (onSuccess ? onSuccess(res.data.data) : onBack()), 900);
      }
    } catch (err) {
      const message = err.response?.data?.error || err.response?.data?.message || err.message || 'Registration failed';
      setError(message);
      setToast({ type: 'error', message });
    } finally {
      setLoading(false);
    }
  };

  const inputClass = 'w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition';
  const labelClass = 'block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-purple-950/20 flex items-center justify-center p-4">
      <Toast toast={toast} onClose={() => setToast(null)} />

      <div className="w-full max-w-md bg-slate-900/90 backdrop-blur-md border border-purple-900/40 rounded-3xl p-8 shadow-2xl shadow-purple-500/10">

        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-500 flex items-center justify-center mx-auto mb-4 shadow-xl shadow-purple-600/30">
            <UserPlus className="w-9 h-9 text-white" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white">
            Register <span className="text-purple-400">Staff Account</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Create portal accounts for Admin, Biller, Warehouse or Delivery staff
          </p>
        </div>

        {error && (
          <div className="mb-6 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-medium text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className={labelClass}>Full Name</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input type="text" value={form.name} onChange={update('name')} required placeholder="Muhammad Ali" className={inputClass} />
            </div>
          </div>

          <div>
            <label className={labelClass}>Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input type="email" value={form.email} onChange={update('email')} required placeholder="staff@pharma.com" className={inputClass} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Username</label>
              <div className="relative">
                <BadgeCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input type="text" value={form.username} onChange={update('username')} required placeholder="ali" className={inputClass} />
              </div>
            </div>
            <div>
              <label className={labelClass}>Phone (optional)</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input type="tel" value={form.phone} onChange={update('phone')} placeholder="0300-1234567" className={inputClass} />
              </div>
            </div>
          </div>

          <div>
            <label className={labelClass}>Portal Role</label>
            <select value={form.role} onChange={update('role')} className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition">
              {ROLES.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Password</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input type="password" value={form.password} onChange={update('password')} required minLength={6} placeholder="Min 6 characters" className={inputClass} />
              </div>
            </div>
            <div>
              <label className={labelClass}>Confirm Password</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input type="password" value={form.confirmPassword} onChange={update('confirmPassword')} required minLength={6} placeholder="Repeat password" className={inputClass} />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 disabled:opacity-50 text-white font-bold text-sm rounded-xl shadow-lg shadow-purple-600/30 transition flex items-center justify-center gap-2"
          >
            {loading ? 'Creating Account...' : (
              <>
                Create Account <UserPlus className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <button
          onClick={onBack}
          className="mt-6 w-full text-center text-xs font-semibold text-slate-400 hover:text-purple-400 transition inline-flex items-center justify-center gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
        </button>

      </div>
    </div>
  );
}
