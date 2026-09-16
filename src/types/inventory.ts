import { Database, PartCondition, StockStatus } from "./database.types";

export type Part = Database["public"]["Tables"]["parts"]["Row"];
export type WarehouseLocation = Database["public"]["Tables"]["warehouse_locations"]["Row"];
export type VehicleCompatibility = Database["public"]["Tables"]["vehicle_compatibility"]["Row"];
export type StockMovement = Database["public"]["Tables"]["stock_movements"]["Row"];

export interface PartWithInventory extends Part {
  total_stock: number;
  available_stock: number;
  quarantine_stock: number;
  barcodes: string[];
  hkn_sku?: string;
  category?: string;
  condition?: string;
  description?: string;
  unit?: string;
  superseded_by_id?: string | null;
  cost_price?: number;
  sale_price?: number;
  critical_stock_threshold?: number;
  locations: {
    location_id: string;
    location_code: string;
    quantity: number;
    status: StockStatus;
  }[];
  compatibility: {
    make: string;
    model: string;
    years: string;
    engine_code?: string | null;
  }[];
}

export interface BarcodeScanResult {
  barcode: string;
  timestamp: number;
  format?: string;
}
