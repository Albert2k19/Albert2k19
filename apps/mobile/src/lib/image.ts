/** Ambil foto dari kamera/galeri, perkecil, dan ubah jadi data URL JPEG untuk diunggah. */
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

const MAX_SIDE = 1280;

async function toDataUrl(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const ctx = ImageManipulator.manipulate(asset.uri);
  if ((asset.width ?? 0) > MAX_SIDE || (asset.height ?? 0) > MAX_SIDE) {
    if ((asset.width ?? 0) >= (asset.height ?? 0)) ctx.resize({ width: MAX_SIDE });
    else ctx.resize({ height: MAX_SIDE });
  }
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: true });
  if (!out.base64) throw new Error("Gagal memproses gambar");
  return `data:image/jpeg;base64,${out.base64}`;
}

export async function pickImages(opts: { camera?: boolean; multiple?: boolean; limit?: number } = {}): Promise<string[]> {
  if (opts.camera) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error("Izin kamera ditolak. Aktifkan di pengaturan HP.");
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.9 });
    if (res.canceled) return [];
    return Promise.all(res.assets.map(toDataUrl));
  }
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 0.9,
    allowsMultipleSelection: opts.multiple ?? false,
    selectionLimit: opts.limit ?? 1,
  });
  if (res.canceled) return [];
  return Promise.all(res.assets.map(toDataUrl));
}
