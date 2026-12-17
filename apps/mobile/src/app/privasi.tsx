import { View } from "react-native";
import { Body, H2, Screen, Small } from "@/components/ui";
import { Header } from "@/components/Header";

const SECTIONS: Array<[string, string]> = [
  [
    "Data yang kami kumpulkan",
    "Nama dan email dari akun Google/Apple, foto avatar yang kamu unggah, foto item lemari, screenshot yang kamu pindai, pesan ke stylist, agenda planner, serta data pemakaian (kuota dan klik link belanja).",
  ],
  [
    "Untuk apa data dipakai",
    "Foto diproses untuk membuat avatar, memisahkan item dari latar, memberi tag, mencari item mirip, dan membuat gambar try-on. Data pemakaian dipakai untuk kuota, komisi undangan, dan perbaikan layanan. Kami tidak menjual data pribadimu.",
  ],
  [
    "Pemrosesan oleh penyedia AI",
    "Dengan persetujuanmu, foto dikirim ke penyedia AI pihak ketiga (layanan pembuatan gambar, analisis gambar, dan model bahasa) hanya untuk menjalankan fitur di atas. Setiap pemanggilan AI dicatat untuk audit biaya dan keamanan.",
  ],
  [
    "Penyimpanan",
    "Foto disimpan di penyimpanan cloud terenkripsi dan hanya bisa dibuka lewat tautan bertanda tangan yang kedaluwarsa. Avatar Moodis (bukan avatarmu) dipakai bersama untuk pratinjau katalog.",
  ],
  [
    "Hak kamu (UU PDP)",
    "Kamu bisa menghapus semua foto atau menghapus akun kapan saja dari menu Profil. Penghapusan akun menghapus seluruh data pribadimu dari server kami. Kamu juga bisa menarik persetujuan dengan menghapus akun.",
  ],
  ["Usia", "Moodis hanya untuk pengguna berusia 18 tahun ke atas."],
  [
    "Belanja & afiliasi",
    "Link belanja melewati go.moodis.id lalu ke Shopee. Moodis bisa menerima komisi afiliasi tanpa biaya tambahan untukmu.",
  ],
];

export default function Privasi() {
  return (
    <Screen edges={["top", "bottom"]}>
      <Header title="Privasi & data" back />
      {SECTIONS.map(([t, b]) => (
        <View key={t} style={{ gap: 6 }}>
          <H2>{t}</H2>
          <Body>{b}</Body>
        </View>
      ))}
      <Small>Ringkasan ini perlu ditinjau konsultan hukum sebelum rilis.</Small>
    </Screen>
  );
}
