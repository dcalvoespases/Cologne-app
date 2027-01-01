import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/** The usual bottle colors, for a cologne added by hand. The names are in `add.colors`. */
export const COLORS = { darkBlue: '#1f2a55', brown: '#7a4b2a', teal: '#17627f', darkRed: '#7d2a2b', green: '#3f7a5a', purple: '#54408f', orange: '#d9780f', lightBlue: '#5f95b8', black: '#2d2f2e' };

/** One photo as base64, at most 1600 long. WebP, because a JPEG would turn a bottle already cut out black around it. null: nothing chosen. Throws when it cannot be read, or Error('camera') when the camera is not allowed. `onChosen`: there is one, and making it smaller may take a moment. */
export async function pickPhoto({ camera, onChosen }: { camera?: boolean; onChosen?: () => void } = {}) {
  if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('camera');
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9 };
  const r = camera ? await ImagePicker.launchCameraAsync({ ...opts, cameraType: ImagePicker.CameraType.back }) : await ImagePicker.launchImageLibraryAsync(opts);
  const a = r.canceled ? undefined : r.assets?.[0];
  if (!a) return null;
  onChosen?.();
  return smaller(a);
}

export async function smaller(a: ImagePicker.ImagePickerAsset) {
  // A browser lets any file through.
  if (!a.width) throw new Error('not an image');
  // Made smaller while it is read: a phone may not have the memory for a whole photo of 100 megapixels.
  return (await (await ImageManipulator.manipulate(a.uri, { maxWidth: 1600, maxHeight: 1600 }).renderAsync()).saveAsync({ format: SaveFormat.WEBP, compress: 0.85, base64: true })).base64!;
}
