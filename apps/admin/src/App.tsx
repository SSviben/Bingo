import MainLayout from '@/components/MainLayout';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useAuth } from '@/hooks/useAuth';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import BingoCardManagement from './pages/BingoCardManagement';
import BlogManagement from './pages/BlogManagement';
import BlogPostEditor from './pages/BlogPostEditor';
import ChallengeManagement from './pages/ChallengeManagement';
import Login from './pages/Login';
import NotFound from './pages/NotFound';
import PricingTiers from './pages/PricingTiers';
import Revenue from './pages/Revenue';
import UserManagement from './pages/UserManagement';

const queryClient = new QueryClient();

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Login />;
  }

  return <>{children}</>;
};

const App = () => (
  <ThemeProvider defaultTheme="light">
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <MainLayout>
                    <UserManagement />
                  </MainLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/users"
              element={
                <ProtectedRoute>
                  <MainLayout>
                    <UserManagement />
                  </MainLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/revenue"
              element={
                <ProtectedRoute>
                  <MainLayout>
                    <Revenue />
                  </MainLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/bingocards"
              element={
                <ProtectedRoute>
                  <MainLayout>
                    <BingoCardManagement />
                  </MainLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/challenges"
              element={
                <ProtectedRoute>
                  <MainLayout>
                    <ChallengeManagement />
                  </MainLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/pricingtiers"
              element={
                <ProtectedRoute>
                  <MainLayout>
                    <PricingTiers />
                  </MainLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/blog"
              element={
                <ProtectedRoute>
                  <MainLayout>
                    <BlogManagement />
                  </MainLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/blog/new"
              element={
                <ProtectedRoute>
                  <MainLayout>
                    <BlogPostEditor />
                  </MainLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/blog/:id"
              element={
                <ProtectedRoute>
                  <MainLayout>
                    <BlogPostEditor />
                  </MainLayout>
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
