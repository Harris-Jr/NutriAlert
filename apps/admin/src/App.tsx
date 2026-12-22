import { useQuery } from '@tanstack/react-query';
import { Navigate, NavLink, Outlet, Route, Routes } from 'react-router';
import { api } from './api';
import { useAuth } from './auth';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { ReviewQueue } from './pages/ReviewQueue';
import { ArticleEdit, Articles } from './pages/Articles';
import { Categories } from './pages/Categories';
import { FactEdit, Facts } from './pages/Facts';
import { QuestionEdit, QuestionImport, Questions } from './pages/Questions';
import { AlertEdit, AlertFeeds, Alerts } from './pages/Alerts';
import { FoodEdit, FoodImport, Foods } from './pages/Foods';
import { IngredientEdit, Ingredients } from './pages/Ingredients';
import { Sources } from './pages/Sources';
import { Clinical } from './pages/Clinical';
import { UiStrings } from './pages/UiStrings';
import { Audit, Languages, Users } from './pages/Settings';
import { BrandLogo } from './components/BrandLogo';

export function App() {
  const { user, loading } = useAuth();
  if (loading) return <div className="center">Loading…</div>;
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route element={user ? <Layout /> : <Navigate to="/login" replace />}>
        <Route index element={<Dashboard />} />
        <Route path="review" element={<ReviewQueue />} />
        <Route path="articles" element={<Articles />} />
        <Route path="articles/:id" element={<ArticleEdit />} />
        <Route path="categories" element={<Categories />} />
        <Route path="facts" element={<Facts />} />
        <Route path="facts/:id" element={<FactEdit />} />
        <Route path="questions" element={<Questions />} />
        <Route path="questions/import" element={<QuestionImport />} />
        <Route path="questions/:id" element={<QuestionEdit />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="alerts/feeds" element={<AlertFeeds />} />
        <Route path="alerts/:id" element={<AlertEdit />} />
        <Route path="foods" element={<Foods />} />
        <Route path="foods/import" element={<FoodImport />} />
        <Route path="foods/:id" element={<FoodEdit />} />
        <Route path="ingredients" element={<Ingredients />} />
        <Route path="ingredients/:id" element={<IngredientEdit />} />
        <Route path="sources" element={<Sources />} />
        <Route path="ui-strings" element={<UiStrings />} />
        <Route path="users" element={<Users />} />
        <Route path="health-workers" element={<Clinical />} />
        <Route path="languages" element={<Languages />} />
        <Route path="audit" element={<Audit />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

function Layout() {
  const { user, logout } = useAuth();
  const queue = useQuery({ queryKey: ['review-queue'], queryFn: () => api<unknown[]>('/admin/translations/queue'), refetchInterval: 60_000 });
  // Health worker requests waiting for an admin. Only admins can see them.
  const clinicalQueue = useQuery({
    queryKey: ['clinical', 'PENDING', 'count'],
    queryFn: () => api<{ total: number }>('/admin/clinical', { query: { status: 'PENDING', pageSize: 1 } }),
    enabled: user?.role === 'ADMIN',
    refetchInterval: 60_000,
  });
  const link = (to: string, label: string, badge?: number) => (
    <NavLink to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
      {label}
      {badge ? <span className="count">{badge}</span> : null}
    </NavLink>
  );
  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Main">
        <div className="brand">
          {/* Horizontal mark where the sidebar has room; the emblem on very narrow screens. */}
          <BrandLogo width={150} className="brand-full" />
          <BrandLogo variant="symbol" width={40} className="brand-symbol" decorative />
          <span className="brand-label">Content admin</span>
        </div>
        {link('/', 'Overview')}
        {link('/review', 'Review queue', queue.data?.length)}
        <p className="nav-group">Learning</p>
        {link('/articles', 'Guides')}
        {link('/categories', 'Topics')}
        {link('/questions', 'Question bank')}
        {link('/facts', 'Myths & facts')}
        <p className="nav-group">Scanning</p>
        {link('/foods', 'Food table')}
        {link('/ingredients', 'Ingredients')}
        <p className="nav-group">Alerts</p>
        {link('/alerts', 'Alerts')}
        {link('/alerts/feeds', 'Official feeds')}
        <p className="nav-group">Reference</p>
        {link('/sources', 'Sources & laws')}
        {link('/ui-strings', 'App text')}
        {link('/languages', 'Languages')}
        <p className="nav-group">Admin</p>
        {link('/users', 'People & roles')}
        {user?.role === 'ADMIN' && link('/health-workers', 'Health workers', clinicalQueue.data?.total)}
        {link('/audit', 'Activity log')}
        <div className="me">
          <span>{user?.name ?? user?.email}</span>
          <span className="badge info">{user?.role.toLowerCase()}</span>
          <button className="btn ghost" onClick={logout}>
            Sign out
          </button>
        </div>
      </nav>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
