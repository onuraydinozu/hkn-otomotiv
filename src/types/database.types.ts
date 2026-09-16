export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = "admin" | "warehouse_staff" | "counter_sales" | "customer";
export type MovementType = "STOCK_IN" | "STOCK_OUT" | "RETURN_INSPECT" | "TRANSFER" | "WASTE_SCRAP" | "ADJUSTMENT";
export type PartCondition = "NEW_OEM" | "NEW_AFTERMARKET" | "REFURBISHED" | "USED";
export type StockStatus = "AVAILABLE" | "RESERVED" | "QUARANTINE" | "DAMAGED";

export interface Database {
  public: {
    Tables: {
      warehouse_locations: {
        Row: {
          id: string;
          warehouse_code: string;
          aisle: string;
          shelf: string;
          bin: string;
          barcode: string;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          warehouse_code: string;
          aisle: string;
          shelf: string;
          bin: string;
          barcode: string;
          is_active?: boolean;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["warehouse_locations"]["Insert"]>;
      };
      parts: {
        Row: {
          id: string;
          hkn_sku: string;
          name: string;
          description: string | null;
          brand: string;
          oem_number: string;
          superseded_by_id: string | null;
          category: string;
          condition: PartCondition;
          unit: string;
          cost_price: number;
          sale_price: number;
          critical_stock_threshold: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          hkn_sku: string;
          name: string;
          description?: string | null;
          brand: string;
          oem_number: string;
          superseded_by_id?: string | null;
          category: string;
          condition?: PartCondition;
          unit?: string;
          cost_price?: number;
          sale_price?: number;
          critical_stock_threshold?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["parts"]["Insert"]>;
      };
      part_barcodes: {
        Row: {
          id: string;
          part_id: string;
          barcode: string;
          is_primary: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          part_id: string;
          barcode: string;
          is_primary?: boolean;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["part_barcodes"]["Insert"]>;
      };
      vehicle_compatibility: {
        Row: {
          id: string;
          part_id: string;
          make: string;
          model: string;
          year_start: number;
          year_end: number | null;
          engine_code: string | null;
          chassis_prefix: string | null;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          part_id: string;
          make: string;
          model: string;
          year_start: number;
          year_end?: number | null;
          engine_code?: string | null;
          chassis_prefix?: string | null;
          notes?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["vehicle_compatibility"]["Insert"]>;
      };
      inventory_stocks: {
        Row: {
          id: string;
          part_id: string;
          location_id: string;
          quantity: number;
          status: StockStatus;
          last_counted_at: string | null;
        };
        Insert: {
          id?: string;
          part_id: string;
          location_id: string;
          quantity?: number;
          status?: StockStatus;
          last_counted_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["inventory_stocks"]["Insert"]>;
      };
      stock_movements: {
        Row: {
          id: string;
          part_id: string;
          from_location_id: string | null;
          to_location_id: string | null;
          quantity: number;
          type: MovementType;
          document_no: string | null;
          user_id: string;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          part_id: string;
          from_location_id?: string | null;
          to_location_id?: string | null;
          quantity: number;
          type: MovementType;
          document_no?: string | null;
          user_id: string;
          notes?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["stock_movements"]["Insert"]>;
      };
    };
  };
}
