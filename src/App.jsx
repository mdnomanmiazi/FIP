import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import Layout from './components/Layout';
import { Login, Setup, Forgot, Reset } from './pages/AuthPages';
import Dashboard from './pages/Dashboard';
import Shops from './pages/Shops';
import ShopForm from './pages/ShopForm';
import ShopDetail from './pages/ShopDetail';
import MapView from './pages/MapView';
import Orders from './pages/Orders';
import Users from './pages/Users';
import Products from './pages/Products';
import Settings from './pages/Settings';

function Protected({ children }) {
  const { session, profile, loading, signOut } = useAuth();
  if (loading) return <div className="auth-wrap"><p className="muted">Loading…</p></div>;
  if (!session) return <Navigate to="/login" replace />;
  if (!profile) { signOut(); return <Navigate to="/login" replace />; }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/setup" element={<Setup />} />
      <Route path="/forgot" element={<Forgot />} />
      <Route path="/reset" element={<Reset />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/shops" element={<Shops />} />
        <Route path="/shops/new" element={<ShopForm />} />
        <Route path="/shops/:id" element={<ShopDetail />} />
        <Route path="/shops/:id/edit" element={<ShopForm />} />
        <Route path="/map" element={<MapView />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/products" element={<Products />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/users" element={<Users />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
