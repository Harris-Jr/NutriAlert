import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export interface LanguageRow {
  code: string;
  name: string;
  nativeName: string;
  enabled: boolean;
  order: number;
}
export interface SourceRow {
  id: string;
  title: string;
  type: string;
  publisher: string | null;
  year: number | null;
  url: string | null;
  citation: string | null;
}
export interface CategoryRow {
  id: string;
  slug: string;
  icon: string | null;
  order: number;
  name: string;
  languages: Record<string, string>;
  _count: { articles: number; questions: number };
}

export const useLanguages = () =>
  useQuery({ queryKey: ['languages'], queryFn: () => api<LanguageRow[]>('/admin/languages'), staleTime: 60_000 });
export const useSources = () => useQuery({ queryKey: ['sources'], queryFn: () => api<SourceRow[]>('/admin/sources') });
export const useCategories = () => useQuery({ queryKey: ['categories'], queryFn: () => api<CategoryRow[]>('/admin/categories') });
export const langCodes = (langs?: LanguageRow[]) => (langs ?? []).map((l) => l.code);
