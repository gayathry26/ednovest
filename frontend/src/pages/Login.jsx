import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiError } from '../api.js';
import { homePathFor } from '../navigation.js';
import { Alert } from '../components/ui.jsx';

const DEMO = [
  ['Admin', 'admin@edvonest.com'],
  ['MD', 'md@edvonest.com'],
  ['Principal', 'principal@edvonest.com'],
  ['Accountant', 'accountant@edvonest.com'],
  ['Faculty', 'teacher.math@edvonest.com'],
  ['Parent', 'parent1@edvonest.com'],
  ['Student', 'student1@edvonest.com'],
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const u = await login(email, password);
      navigate(homePathFor(u.role_code), { replace: true });
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="card w-full max-w-md p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-coral text-lg font-extrabold text-white">E</div>
          <div>
            <h1 className="text-xl font-extrabold">EdvoNest School ERP</h1>
            <p className="text-xs text-muted">Learn • Grow • Succeed</p>
          </div>
        </div>
        <Alert>{error}</Alert>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label">Email or username</label>
            <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </div>
          <div>
            <label className="label">Password</label>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <button className="btn-primary w-full" disabled={busy}>
            <LogIn size={16} /> {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <div className="mt-6 border-t border-line pt-4">
          <p className="mb-2 text-xs font-semibold text-muted">Demo accounts (password: password123)</p>
          <div className="flex flex-wrap gap-2">
            {DEMO.map(([label, mail]) => (
              <button
                key={mail}
                type="button"
                className="rounded-lg border border-line px-2.5 py-1 text-xs font-medium hover:border-coral hover:text-coral"
                onClick={() => {
                  setEmail(mail);
                  setPassword('password123');
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
