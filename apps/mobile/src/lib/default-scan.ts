import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
const key = 'na.defaultScan';
export function useDefaultScan() {
  const client = useQueryClient();
  const { data } = useQuery({
    queryKey: [key],
    queryFn: () => AsyncStorage.getItem(key),
    networkMode: 'always',
    staleTime: Infinity,
  });
  const preferred: 'meal' | 'label' = data === 'label' ? 'label' : 'meal';
  async function save(value: 'meal' | 'label') {
    await AsyncStorage.setItem(key, value);
    client.setQueryData([key], value);
  }
  return { preferred, save };
}
