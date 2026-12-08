import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { homePathFor } from '../navigation.js';

export default function Unauthorized() {
  const { user } = useAuth();
  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="card max-w-md p-8 text-center">
        <ShieldAlert className="mx-auto mb-3 text-coral" size={40} />
        <h1 className="text-xl font-extrabold">Access denied</h1>
        <p className="mt-2 text-sm text-muted">Your role does not have permission to open this module.</p>
        <Link to={user ? homePathFor(user.role_code) : '/login'} className="btn-primary mt-6">Go to my home</Link>
      </div>
    </div>
  );
}
