import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { TeamSelectPage } from './pages/TeamSelectPage';
import { WorkspacePage } from './pages/WorkspacePage';

function AppRoutes() {
  const { user, token, isAddingTeam } = useAuth();
  if (user && token && !isAddingTeam) {
    return <WorkspacePage />;
  }
  return <TeamSelectPage />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </ToastProvider>
  );
}
