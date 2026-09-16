-- ==============================================================================
-- HKN OTOMOTİV: SUPABASE TAM VERİTABANI ŞEMASI, İLİŞKİLER VE TETİKLEYİCİLER
-- ==============================================================================
-- Bu SQL betiğini Supabase Dashboard -> SQL Editor alanına yapıştırıp "Run" diyerek
-- tüm tabloları, tetikleyicileri (Trigger) ve başlangıç verilerini oluşturabilirsiniz.

-- 0. Gerekli Eklentiler
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------------------------
-- 1. KULLANICILAR VE PROFİLLER (Kullanıcı & Yetki Yönetimi)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'staff', 'counter')),
    role_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 2. CARİ HESAPLAR (Ustalar, Müşteriler ve Tedarikçiler)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.accounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code TEXT UNIQUE NOT NULL, -- Örn: CARI-001
    name TEXT NOT NULL,        -- Örn: Yılmaz Oto Servis (Ahmet Usta)
    type TEXT NOT NULL CHECK (type IN ('CUSTOMER', 'SUPPLIER')), -- Müşteri (Usta) veya Tedarikçi
    phone TEXT,
    city TEXT,
    tax_number TEXT,
    balance NUMERIC(12, 2) NOT NULL DEFAULT 0.00, -- Pozitif: Bizim alacağımız, Negatif: Bizim borcumuz
    last_movement_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 3. PARÇALAR VE KATALOG (Parts)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.parts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    hkn_sku TEXT UNIQUE NOT NULL,
    oem_number TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    brand TEXT NOT NULL,
    category TEXT NOT NULL,
    condition TEXT NOT NULL DEFAULT 'NEW_AFTERMARKET',
    unit TEXT NOT NULL DEFAULT 'ADET',
    cost_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    sale_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    critical_stock_threshold INT NOT NULL DEFAULT 3,
    barcodes TEXT[] DEFAULT '{}',
    compatibility JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Hızlı arama için indeksler
CREATE INDEX IF NOT EXISTS idx_parts_sku ON public.parts(hkn_sku);
CREATE INDEX IF NOT EXISTS idx_parts_oem ON public.parts(oem_number);
CREATE INDEX IF NOT EXISTS idx_parts_name ON public.parts USING gin(to_tsvector('turkish', name));

-- ------------------------------------------------------------------------------
-- 4. DEPO RAFLARI VE STOK MİKTARLARI (Inventory & Locations)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.warehouse_locations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    location_code TEXT UNIQUE NOT NULL, -- Örn: D1-A-04-02, B-02
    zone TEXT NOT NULL DEFAULT 'D1',
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.inventory_stocks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    part_id UUID NOT NULL REFERENCES public.parts(id) ON DELETE CASCADE,
    location_id UUID NOT NULL REFERENCES public.warehouse_locations(id) ON DELETE RESTRICT,
    quantity INT NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'QUARANTINE', 'RESERVED')),
    last_counted_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(part_id, location_id, status)
);

-- ------------------------------------------------------------------------------
-- 5. SATIŞ, MAL KABUL VE TEZGÂH HAREKETLERİ (Counter Transactions)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.counter_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    part_id UUID NOT NULL REFERENCES public.parts(id) ON DELETE RESTRICT,
    account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL, -- Nakit ise NULL, Usta carisi ise account_id
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    type TEXT NOT NULL CHECK (type IN ('SATIS', 'GIRIS')), -- Satış veya Mal Kabul
    payment_method TEXT NOT NULL CHECK (payment_method IN ('NAKIT_KART', 'USTA_CARI', 'TEDARIKCI_FATURA')),
    quantity INT NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(12, 2) NOT NULL,
    total_price NUMERIC(12, 2) NOT NULL,
    shelf_code TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 6. KÖR SAYIM OTURUMLARI VE VARYANS (Blind Audit)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    started_by UUID REFERENCES auth.users(id),
    closed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID NOT NULL REFERENCES public.audit_sessions(id) ON DELETE CASCADE,
    part_id UUID NOT NULL REFERENCES public.parts(id) ON DELETE CASCADE,
    location_code TEXT NOT NULL,
    counted_quantity INT NOT NULL CHECK (counted_quantity >= 0),
    system_quantity INT NOT NULL DEFAULT 0, -- Yönetici raporunda otomatik kıyaslanır
    variance INT GENERATED ALWAYS AS (counted_quantity - system_quantity) STORED,
    counted_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 7. OTOMATİK STOK & CARİ TETİKLEYİCİSİ (TRIGGER)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.process_transaction_trigger()
RETURNS TRIGGER AS $$
DECLARE
    v_location_id UUID;
BEGIN
    -- Verilen raf koduna ait lokasyon ID'sini bul, yoksa oluştur
    IF NEW.shelf_code IS NOT NULL THEN
        SELECT id INTO v_location_id FROM public.warehouse_locations WHERE location_code = NEW.shelf_code LIMIT 1;
        IF v_location_id IS NULL THEN
            INSERT INTO public.warehouse_locations (location_code, zone, description) 
            VALUES (NEW.shelf_code, 'D1', 'Otomatik Oluşturulan Raf')
            RETURNING id INTO v_location_id;
        END IF;
    ELSE
        SELECT id INTO v_location_id FROM public.warehouse_locations LIMIT 1;
    END IF;

    -- A) STOK GÜNCELLEMESİ
    IF NEW.type = 'SATIS' THEN
        -- Satış: Mevcut stoktan düş
        UPDATE public.inventory_stocks
        SET quantity = quantity - NEW.quantity,
            updated_at = NOW()
        WHERE part_id = NEW.part_id AND status = 'AVAILABLE' AND location_id = v_location_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Hata: % rafında parçaya ait stok kaydı bulunamadı veya yetersiz!', NEW.shelf_code;
        END IF;

    ELSIF NEW.type = 'GIRIS' THEN
        -- Mal Kabul: Stoğu artır (Kayıt yoksa oluştur, varsa artır)
        INSERT INTO public.inventory_stocks (part_id, location_id, quantity, status, last_counted_at)
        VALUES (NEW.part_id, v_location_id, NEW.quantity, 'AVAILABLE', NOW())
        ON CONFLICT (part_id, location_id, status)
        DO UPDATE SET quantity = public.inventory_stocks.quantity + EXCLUDED.quantity,
                      updated_at = NOW();
    END IF;

    -- B) CARİ HESAP BAKİYE GÜNCELLEMESİ
    IF NEW.account_id IS NOT NULL THEN
        IF NEW.type = 'SATIS' AND NEW.payment_method = 'USTA_CARI' THEN
            -- Usta borçlandı -> Alacağımız arttı (+ Bakiye)
            UPDATE public.accounts
            SET balance = balance + NEW.total_price,
                last_movement_at = NOW()
            WHERE id = NEW.account_id;

        ELSIF NEW.type = 'GIRIS' THEN
            -- Tedarikçiden mal alındı -> Borcumuz arttı (- Bakiye)
            UPDATE public.accounts
            SET balance = balance - NEW.total_price,
                last_movement_at = NOW()
            WHERE id = NEW.account_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_auto_stock_and_account ON public.counter_transactions;

CREATE TRIGGER trg_auto_stock_and_account
AFTER INSERT ON public.counter_transactions
FOR EACH ROW
EXECUTE FUNCTION public.process_transaction_trigger();

-- ------------------------------------------------------------------------------
-- 8. BAŞLANGIÇ TOHUM VERİLERİ (Seed Data)
-- ------------------------------------------------------------------------------
-- Standart Raflar
INSERT INTO public.warehouse_locations (location_code, zone, description) VALUES
('B-02', 'D1', 'Hızlı Tezgâh Ön Rafı'),
('D1-A-04-02', 'D1', 'Fren & Balata Reyonu'),
('D1-B-01-05', 'D1', 'Filtre Grubu Reyonu'),
('D1-C-10-01', 'D1', 'Motor & Triger Reyonu'),
('D1-E-02-04', 'D1', 'Süspansiyon & Amortisör Reyonu')
ON CONFLICT (location_code) DO NOTHING;

-- Örnek Cariler (Ustalar & Tedarikçiler)
INSERT INTO public.accounts (code, name, type, phone, city, balance) VALUES
('CARI-001', 'Yılmaz Oto Servis (Ahmet Usta)', 'CUSTOMER', '0532 555 01 22', 'İstanbul', 14500.00),
('CARI-002', 'Özkan Kardeşler Mekanik (Mehmet Usta)', 'CUSTOMER', '0544 333 44 55', 'Bursa', 8200.00),
('CARI-003', 'Maysan Mando Dağıtım A.Ş.', 'SUPPLIER', '0216 444 00 11', 'Kocaeli', -32000.00),
('CARI-004', 'Bosch Türkiye Otomotiv Yedek Parça', 'SUPPLIER', '0212 333 22 11', 'İstanbul', -65400.00)
ON CONFLICT (code) DO NOTHING;

-- Örnek Parçalar (Katalog)
INSERT INTO public.parts (id, hkn_sku, oem_number, name, description, brand, category, condition, unit, cost_price, sale_price, critical_stock_threshold, barcodes) VALUES
('a0000001-0000-0000-0000-000000000001', 'HKN-FRN-001', '5Q0698151B', 'Ön Fren Balata Takımı', 'Seramik formüllü, yüksek ısıya dayanıklı ön aks fren balata seti.', 'Bosch', 'Fren Sistemi', 'NEW_AFTERMARKET', 'TAKIM', 650.00, 1150.00, 4, ARRAY['4047024847123', '5Q0698151B']),
('a0000002-0000-0000-0000-000000000002', 'HKN-FLT-004', '03N115562B', 'Yağ Filtresi (Metal Gövde)', 'Yüksek filtrasyon kapasiteli orijinal filtre elemanı.', 'Mann-Filter', 'Filtre Grubu', 'NEW_AFTERMARKET', 'ADET', 180.00, 340.00, 8, ARRAY['4011558055622', '03N115562B']),
('a0000003-0000-0000-0000-000000000003', 'HKN-MOT-012', '04L198119A', 'Triger Kayış Seti + Devirdaim Pompası', 'Komple ağır bakım seti. Gergi bilyaları ve su pompası dahildir.', 'Continental', 'Motor Mekanik', 'NEW_AFTERMARKET', 'SET', 2850.00, 4750.00, 2, ARRAY['4010858793012', '04L198119A']),
('a0000004-0000-0000-0000-000000000004', 'HKN-SUS-007', '5Q0513029', 'Arka Amortisör (Gazlı)', 'Konfor ve yol tutuş odaklı orijinal eşdeğer arka amortisör.', 'Sachs', 'Süspansiyon & Yürüyen', 'NEW_AFTERMARKET', 'ADET', 1100.00, 1850.00, 3, ARRAY['4013872859011', '5Q0513029']),
('a0000005-0000-0000-0000-000000000005', 'HKN-ATE-002', '04E905601B', 'İridyum Buji Seti (4 Adet)', 'Uzun ömürlü, yüksek ateşleme verimli orijinal iridyum buji.', 'NGK', 'Ateşleme & Elektrik', 'NEW_AFTERMARKET', 'TAKIM', 420.00, 780.00, 5, ARRAY['087295194953', '04E905601B'])
ON CONFLICT (hkn_sku) DO NOTHING;

-- İlk Stoklar
INSERT INTO public.inventory_stocks (part_id, location_id, quantity, status)
SELECT p.id, l.id, 12, 'AVAILABLE'
FROM public.parts p, public.warehouse_locations l
WHERE p.hkn_sku = 'HKN-FRN-001' AND l.location_code = 'D1-A-04-02'
ON CONFLICT DO NOTHING;

INSERT INTO public.inventory_stocks (part_id, location_id, quantity, status)
SELECT p.id, l.id, 18, 'AVAILABLE'
FROM public.parts p, public.warehouse_locations l
WHERE p.hkn_sku = 'HKN-FLT-004' AND l.location_code = 'D1-B-01-05'
ON CONFLICT DO NOTHING;

INSERT INTO public.inventory_stocks (part_id, location_id, quantity, status)
SELECT p.id, l.id, 1, 'AVAILABLE' -- Kritik stok seviyesi
FROM public.parts p, public.warehouse_locations l
WHERE p.hkn_sku = 'HKN-MOT-012' AND l.location_code = 'D1-C-10-01'
ON CONFLICT DO NOTHING;

-- ------------------------------------------------------------------------------
-- 9. ROW LEVEL SECURITY (RLS) POLİTİKALARI
-- ------------------------------------------------------------------------------
ALTER TABLE public.parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_stocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouse_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counter_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Şirket içi dahili erişim politikaları (Anon ve Authenticated kullanıcılara tam yetki)
CREATE POLICY "Public Read Parts" ON public.parts FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public Read Accounts" ON public.accounts FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public Read Stocks" ON public.inventory_stocks FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public Read Locations" ON public.warehouse_locations FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public Read Transactions" ON public.counter_transactions FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public Read Audits" ON public.audit_sessions FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public Read Audit Records" ON public.audit_records FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public Read Profiles" ON public.profiles FOR ALL USING (true) WITH CHECK (true);

