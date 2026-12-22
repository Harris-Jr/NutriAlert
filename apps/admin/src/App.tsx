import { useQuery } from '@tanstack/react-query';
import { Navigate, Outlet, Route, Routes } from 'react-router';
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
import { Sidebar } from './components/Sidebar';
import { Profile } from './pages/Profile';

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
        <Route path="settings/profile" element={<Profile />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

function Layout() {
  const { user } = useAuth();
  const queue = useQuery({ queryKey: ['review-queue'], queryFn: () => api<unknown[]>('/admin/translations/queue'), refetchInterval: 60_000 });
  // Health worker requests waiting for an admin. Only admins can see them.
  const clinicalQueue = useQuery({
    queryKey: ['clinical', 'PENDING', 'count'],
    queryFn: () => api<{ total: number }>('/admin/clinical', { query: { status: 'PENDING', pageSize: 1 } }),
    enabled: user?.role === 'ADMIN',
    refetchInterval: 60_000,
  });
  return (
    <div className="shell">
      <Sidebar reviewCount={queue.data?.length} healthCount={clinicalQueue.data?.total} />
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
