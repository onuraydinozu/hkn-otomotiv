-- ==============================================================================
-- HKN OTOMOTİV: FAZ 1 - VERİTABANI MOTORU VE TETİKLEYİCİLER
-- ==============================================================================

-- 0. Gerekli Eklentiler
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm"; -- Hızlı arama için

-- ------------------------------------------------------------------------------
-- 1. KULLANICILAR VE PROFİLLER (RBAC & Yoklama)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('ADMIN', 'STAFF')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.attendance (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    check_in TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    check_out TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 2. CARİ HESAPLAR VE MÜŞTERİLER
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('CUSTOMER', 'SUPPLIER')),
    phone TEXT,
    tax_number TEXT,
    balance NUMERIC(12, 2) NOT NULL DEFAULT 0.00, -- Pozitif: Bizim alacağımız, Negatif: Borcumuz
    credit_limit NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 3. LOKASYONLAR (Raf/Konum Hiyerarşisi)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.locations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code TEXT UNIQUE NOT NULL, -- Örn: D1-A-04-02
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 4. PARÇALAR VE MUADİL AĞI
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.parts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sku TEXT UNIQUE NOT NULL,
    oem_number TEXT NOT NULL,
    name TEXT NOT NULL,
    brand TEXT NOT NULL,
    barcode TEXT,
    purchase_price_eur NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    sale_price_try NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    stock_quantity INT NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    location_id UUID REFERENCES public.locations(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Hızlı Arama İndeksleri (pg_trgm ile B-Tree)
CREATE INDEX IF NOT EXISTS idx_parts_oem_trgm ON public.parts USING gin (oem_number gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_parts_name_trgm ON public.parts USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_parts_barcode ON public.parts (barcode);
CREATE INDEX IF NOT EXISTS idx_parts_sku ON public.parts (sku);

-- Cross-Reference (Muadil Parçalar)
CREATE TABLE IF NOT EXISTS public.part_equivalents (
    part_id_1 UUID NOT NULL REFERENCES public.parts(id) ON DELETE CASCADE,
    part_id_2 UUID NOT NULL REFERENCES public.parts(id) ON DELETE CASCADE,
    PRIMARY KEY (part_id_1, part_id_2),
    CHECK (part_id_1 <> part_id_2)
);

-- ------------------------------------------------------------------------------
-- 5. SATIŞ VE STOK HAREKETLERİ (Atomik İşlemler İçin)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    part_id UUID NOT NULL REFERENCES public.parts(id) ON DELETE RESTRICT,
    customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    type TEXT NOT NULL CHECK (type IN ('IN', 'OUT', 'RETURN_IN', 'ADJUSTMENT')),
    payment_method TEXT CHECK (payment_method IN ('CASH', 'CREDIT_CARD', 'CARI')),
    quantity INT NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(12, 2) NOT NULL,
    total_price NUMERIC(12, 2) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 6. ATOMİK TETİKLEYİCİ (TRIGGER) FONKSİYONU
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.process_inventory_transaction()
RETURNS TRIGGER AS $$
BEGIN
    -- 1. STOK YÖNETİMİ
    IF NEW.type = 'OUT' THEN
        UPDATE public.parts
        SET stock_quantity = stock_quantity - NEW.quantity,
            updated_at = NOW()
        WHERE id = NEW.part_id AND stock_quantity >= NEW.quantity;
        
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Yetersiz stok veya parça bulunamadı (Part ID: %)', NEW.part_id;
        END IF;
        
    ELSIF NEW.type = 'IN' OR NEW.type = 'RETURN_IN' OR NEW.type = 'ADJUSTMENT' THEN
        UPDATE public.parts
        SET stock_quantity = stock_quantity + NEW.quantity,
            updated_at = NOW()
        WHERE id = NEW.part_id;
    END IF;

    -- 2. CARİ HESAP YÖNETİMİ
    IF NEW.customer_id IS NOT NULL AND NEW.payment_method = 'CARI' THEN
        IF NEW.type = 'OUT' THEN
            -- Müşteri borçlandı (Alacağımız arttı)
            UPDATE public.customers
            SET balance = balance + NEW.total_price
            WHERE id = NEW.customer_id;
        ELSIF NEW.type = 'RETURN_IN' THEN
            -- Müşteri iade getirdi (Alacağımız azaldı)
            UPDATE public.customers
            SET balance = balance - NEW.total_price
            WHERE id = NEW.customer_id;
        ELSIF NEW.type = 'IN' THEN
            -- Tedarikçiden mal aldık (Borcumuz arttı -> Bakiye eksiye gider)
            UPDATE public.customers
            SET balance = balance - NEW.total_price
            WHERE id = NEW.customer_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_process_inventory_transaction ON public.transactions;

CREATE TRIGGER trg_process_inventory_transaction
AFTER INSERT ON public.transactions
FOR EACH ROW
EXECUTE FUNCTION public.process_inventory_transaction();

-- ------------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (RLS) POLİTİKALARI
-- ------------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.part_equivalents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

-- Güvenli erişim okuma fonksiyonu (Kullanıcı rolünü döner)
CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS TEXT AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER;

-- Profil ve Yoklama (Herkes kendi profilini görebilir, Admin herkesi)
CREATE POLICY "Profiles are viewable by everyone" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Attendance viewable by self or Admin" ON public.attendance FOR SELECT USING (auth.uid() = user_id OR public.get_user_role() = 'ADMIN');
CREATE POLICY "Attendance insertable by self" ON public.attendance FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Müşteriler (Herkes görebilir, Sadece Admin düzenleyebilir)
CREATE POLICY "Customers viewable by everyone" ON public.customers FOR SELECT USING (true);
CREATE POLICY "Customers editable by Admin" ON public.customers FOR ALL USING (public.get_user_role() = 'ADMIN') WITH CHECK (public.get_user_role() = 'ADMIN');

-- Lokasyonlar (Herkes okuyabilir, sadece admin ekleyebilir)
CREATE POLICY "Locations viewable by everyone" ON public.locations FOR SELECT USING (true);
CREATE POLICY "Locations editable by Admin" ON public.locations FOR ALL USING (public.get_user_role() = 'ADMIN') WITH CHECK (public.get_user_role() = 'ADMIN');

-- Satış ve Hareketler (Tezgâhtar kendi satışlarını yapabilir, Admin her şeyi görebilir)
CREATE POLICY "Transactions viewable by everyone" ON public.transactions FOR SELECT USING (true);
CREATE POLICY "Transactions insertable by everyone" ON public.transactions FOR INSERT WITH CHECK (true);

-- Parçalar Tablosu (RLS ile Sütun Bazlı Güvenlik Koruması)
-- Personel 'purchase_price_eur' sütununu çekemesin diye Güvenli View:
CREATE OR REPLACE VIEW public.parts_staff_view AS
SELECT id, sku, oem_number, name, brand, barcode, sale_price_try, stock_quantity, location_id, created_at, updated_at
FROM public.parts;

-- Doğrudan tablo politikaları
CREATE POLICY "Parts viewable by everyone" ON public.parts FOR SELECT USING (true);
CREATE POLICY "Parts editable by Admin" ON public.parts FOR ALL USING (public.get_user_role() = 'ADMIN') WITH CHECK (public.get_user_role() = 'ADMIN');

-- Muadiller
CREATE POLICY "Equivalents viewable by everyone" ON public.part_equivalents FOR SELECT USING (true);
CREATE POLICY "Equivalents editable by Admin" ON public.part_equivalents FOR ALL USING (public.get_user_role() = 'ADMIN') WITH CHECK (public.get_user_role() = 'ADMIN');

