import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';

/**
 * Takes or chooses a photo and shrinks it before upload (≈150–300 KB instead
 * of several MB) — faster on slow networks and cheaper on data.
 */
export async function getPhoto(source: 'camera' | 'library'): Promise<{ uri: string } | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted && Platform.OS !== 'web') throw new Error('Camera permission is needed to take a photo.');
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, allowsEditing: false };
  const res =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.[0]) return null;
  return preparePhoto(res.assets[0]);
}
export async function preparePhoto(asset: { uri: string; width?: number }): Promise<{ uri: string }> {
  try {
    const ctx = ImageManipulator.manipulate(asset.uri);
    if ((asset.width ?? 0) > 1400) ctx.resize({ width: 1400 });
    const rendered = await ctx.renderAsync();
    const saved = await rendered.saveAsync({ compress: 0.72, format: SaveFormat.JPEG });
    return { uri: saved.uri };
  } catch {
    return { uri: asset.uri };
  }
}

export async function photoForm(uri: string): Promise<FormData> {
  const form = new FormData();
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    form.append('image', blob, 'photo.jpg');
  } else {
    form.append('image', { uri, name: 'photo.jpg', type: 'image/jpeg' } as unknown as Blob);
  }
  return form;
}
