import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import { homePathFor } from './navigation.js';
import AppShell from './components/AppShell.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { Spinner } from './components/ui.jsx';
import Login from './pages/Login.jsx';
import Unauthorized from './pages/Unauthorized.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Students from './pages/Students.jsx';
import StudentAccounts from './pages/StudentAccounts.jsx';
import Academics from './pages/Academics.jsx';
import Faculty from './pages/Faculty.jsx';
import Attendance from './pages/Attendance.jsx';
import Timetable from './pages/Timetable.jsx';
import Homework from './pages/Homework.jsx';
import Examinations from './pages/Examinations.jsx';
import ReportCards from './pages/ReportCards.jsx';
import Fees from './pages/Fees.jsx';
import FinanceAuditLogs from './pages/FinanceAuditLogs.jsx';
import Transport from './pages/Transport.jsx';
import Communication from './pages/Communication.jsx';
import Settings from './pages/Settings.jsx';
import ParentPortal from './pages/ParentPortal.jsx';
import StudentPortal from './pages/StudentPortal.jsx';

function Home() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  return <Navigate to={user ? homePathFor(user.role_code) : '/login'} replace />;
}

const guard = (el) => <ProtectedRoute>{el}</ProtectedRoute>;

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/unauthorized" element={<Unauthorized />} />
      <Route element={guard(<AppShell />)}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/students" element={<Students />} />
        <Route path="/student-accounts" element={<StudentAccounts />} />
        <Route path="/academics" element={<Academics />} />
        <Route path="/faculty" element={<Faculty />} />
        {/* Mark / Daily / Class Attendance all resolve to this single workspace route */}
        <Route path="/attendance" element={<Attendance />} />
        <Route path="/timetable" element={<Timetable />} />
        <Route path="/homework" element={<Homework />} />
        <Route path="/examinations" element={<Examinations />} />
        <Route path="/report-cards" element={<ReportCards />} />
        <Route path="/fees" element={<Fees />} />
        <Route path="/finance-audit" element={<FinanceAuditLogs />} />
        <Route path="/transport" element={<Transport />} />
        <Route path="/communication" element={<Communication />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/parent" element={<ParentPortal />} />
        <Route path="/student" element={<StudentPortal />} />
      </Route>
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
