export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      attendance: {
        Row: {
          id: string
          user_id: string | null
          check_in: string
          check_out: string | null
          notes: string | null
          created_at: string
          work_date?: string | null
          check_in_photo?: string | null
          check_out_photo?: string | null
          staff_name?: string | null
          latitude?: number | null
          longitude?: number | null
        }
        Insert: {
          id?: string
          user_id?: string | null
          check_in?: string
          check_out?: string | null
          notes?: string | null
          created_at?: string
          work_date?: string | null
          check_in_photo?: string | null
          check_out_photo?: string | null
          staff_name?: string | null
          latitude?: number | null
          longitude?: number | null
        }
        Update: {
          id?: string
          user_id?: string | null
          check_in?: string
          check_out?: string | null
          notes?: string | null
          created_at?: string
          work_date?: string | null
          check_in_photo?: string | null
          check_out_photo?: string | null
          staff_name?: string | null
          latitude?: number | null
          longitude?: number | null
        }
      }
      device_locks: {
        Row: {
          id?: string
          staff_name: string
          device_id: string
          created_at?: string
        }
        Insert: {
          id?: string
          staff_name: string
          device_id: string
          created_at?: string
        }
        Update: {
          id?: string
          staff_name?: string
          device_id?: string
          created_at?: string
        }
      }
      customers: {
        Row: {
          id: string
          code: string
          name: string
          type: "CUSTOMER" | "SUPPLIER"
          phone: string | null
          tax_number: string | null
          balance: number
          credit_limit: number
          created_at: string
        }
        Insert: {
          id?: string
          code: string
          name: string
          type: "CUSTOMER" | "SUPPLIER"
          phone?: string | null
          tax_number?: string | null
          balance?: number
          credit_limit?: number
          created_at?: string
        }
        Update: {
          id?: string
          code?: string
          name?: string
          type?: "CUSTOMER" | "SUPPLIER"
          phone?: string | null
          tax_number?: string | null
          balance?: number
          credit_limit?: number
          created_at?: string
        }
      }
      locations: {
        Row: {
          id: string
          code: string
          description: string | null
          created_at: string
        }
        Insert: {
          id?: string
          code: string
          description?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          code?: string
          description?: string | null
          created_at?: string
        }
      }
      part_equivalents: {
        Row: {
          part_id_1: string
          part_id_2: string
        }
        Insert: {
          part_id_1: string
          part_id_2: string
        }
        Update: {
          part_id_1?: string
          part_id_2?: string
        }
      }
      parts: {
        Row: {
          id: string
          sku: string
          oem_number: string
          name: string
          brand: string
          barcode: string | null
          purchase_price_eur: number
          sale_price_try: number
          stock_quantity: number
          location_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          sku: string
          oem_number: string
          name: string
          brand: string
          barcode?: string | null
          purchase_price_eur?: number
          sale_price_try?: number
          stock_quantity?: number
          location_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          sku?: string
          oem_number?: string
          name?: string
          brand?: string
          barcode?: string | null
          purchase_price_eur?: number
          sale_price_try?: number
          stock_quantity?: number
          location_id?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      profiles: {
        Row: {
          id: string
          email: string
          full_name: string
          role: "ADMIN" | "STAFF"
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          email: string
          full_name: string
          role: "ADMIN" | "STAFF"
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          email?: string
          full_name?: string
          role?: "ADMIN" | "STAFF"
          created_at?: string
          updated_at?: string
        }
      }
      transactions: {
        Row: {
          id: string
          part_id: string
          customer_id: string | null
          user_id: string | null
          type: "IN" | "OUT" | "RETURN_IN" | "ADJUSTMENT"
          payment_method: "CASH" | "CREDIT_CARD" | "CARI" | null
          quantity: number
          unit_price: number
          total_price: number
          created_at: string
        }
        Insert: {
          id?: string
          part_id: string
          customer_id?: string | null
          user_id?: string | null
          type: "IN" | "OUT" | "RETURN_IN" | "ADJUSTMENT"
          payment_method?: "CASH" | "CREDIT_CARD" | "CARI" | null
          quantity: number
          unit_price: number
          total_price: number
          created_at?: string
        }
        Update: {
          id?: string
          part_id?: string
          customer_id?: string | null
          user_id?: string | null
          type?: "IN" | "OUT" | "RETURN_IN" | "ADJUSTMENT"
          payment_method?: "CASH" | "CREDIT_CARD" | "CARI" | null
          quantity?: number
          unit_price?: number
          total_price?: number
          created_at?: string
        }
      }
    }
    Views: {
      parts_staff_view: {
        Row: {
          id: string
          sku: string
          oem_number: string
          name: string
          brand: string
          barcode: string | null
          sale_price_try: number
          stock_quantity: number
          location_id: string | null
          created_at: string
          updated_at: string
        }
      }
    }
  }
}

export type PartCondition = "NEW" | "USED" | "REFURBISHED";
export type StockStatus = "AVAILABLE" | "RESERVED" | "QUARANTINE";
