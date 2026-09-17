import { Database, PartCondition, StockStatus } from "./database.types";

export type Part = Database["public"]["Tables"]["parts"]["Row"];

export interface WarehouseLocation {
  id: string;
  code: string;
  description?: string | null;
  shelf?: string | null;
  created_at?: string;
}

export interface VehicleCompatibility {
  id: string;
  part_id: string;
  make: string;
  model: string;
  years: string;
  engine_code?: string | null;
  created_at?: string;
}

export interface StockMovement {
  id: string;
  part_id: string;
  type: "IN" | "OUT" | "RETURN_IN" | "ADJUSTMENT";
  quantity: number;
  notes?: string | null;
  created_at: string;
}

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
