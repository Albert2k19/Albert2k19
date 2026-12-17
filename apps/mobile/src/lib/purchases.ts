/** RevenueCat: langganan Moodis+ lewat App Store dan Google Play. */
import { Platform } from "react-native";
import Purchases, { type PurchasesPackage } from "react-native-purchases";
import { PRODUCT_IDS } from "@moodis/shared";
import { REVENUECAT_KEYS } from "./config";

let configured = false;

export function purchasesAvailable(): boolean {
  return Boolean(Platform.OS === "ios" ? REVENUECAT_KEYS.ios : REVENUECAT_KEYS.android);
}

export async function initPurchases(userId: string) {
  if (!purchasesAvailable()) return;
  if (!configured) {
    Purchases.configure({ apiKey: Platform.OS === "ios" ? REVENUECAT_KEYS.ios : REVENUECAT_KEYS.android, appUserID: userId });
    configured = true;
  } else {
    await Purchases.logIn(userId);
  }
}

export interface PlanPackage {
  id: "monthly" | "yearly";
  priceString: string;
  pkg: PurchasesPackage;
}

export async function getPlusPackages(): Promise<PlanPackage[]> {
  if (!purchasesAvailable()) return [];
  const offerings = await Purchases.getOfferings();
  const current = offerings.current;
  if (!current) return [];
  const out: PlanPackage[] = [];
  if (current.monthly) out.push({ id: "monthly", priceString: current.monthly.product.priceString, pkg: current.monthly });
  if (current.annual) out.push({ id: "yearly", priceString: current.annual.product.priceString, pkg: current.annual });
  return out;
}

export async function buyPackage(p: PlanPackage) {
  await Purchases.purchasePackage(p.pkg);
}

export async function buyTryonPack() {
  if (!purchasesAvailable()) throw new Error("Pembelian belum dikonfigurasi");
  const [product] = await Purchases.getProducts([PRODUCT_IDS.tryonPack], Purchases.PRODUCT_CATEGORY.NON_SUBSCRIPTION);
  if (!product) throw new Error("Paket try-on tidak tersedia");
  await Purchases.purchaseStoreProduct(product);
}

export async function restore() {
  if (!purchasesAvailable()) return;
  await Purchases.restorePurchases();
}
