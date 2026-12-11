import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/authContext';
import LoadingState from './ui/LoadingState';

const ProtectedRoute = ({ children, allowedRoles }) => {
  const { isAuthenticated, initializing, user } = useAuth();
  const location = useLocation();

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <LoadingState label="Restoring your session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/companies" replace />;
  }

  return children;
};

export default ProtectedRoute;
