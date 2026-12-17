/** Di web, langganan tidak dijual (tagihan lewat App Store / Google Play). */
export function purchasesAvailable(): boolean {
  return false;
}
export async function initPurchases(_userId: string) {}
export interface PlanPackage {
  id: "monthly" | "yearly";
  priceString: string;
  pkg: unknown;
}
export async function getPlusPackages(): Promise<PlanPackage[]> {
  return [];
}
export async function buyPackage(_p: PlanPackage) {
  throw new Error("Berlangganan tersedia di aplikasi Android dan iOS");
}
export async function buyTryonPack() {
  throw new Error("Pembelian tersedia di aplikasi Android dan iOS");
}
export async function restore() {}
