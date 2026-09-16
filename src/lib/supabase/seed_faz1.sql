-- FAZ 1 ÖRNEK VERİLERİ (SEED)

-- 1. Lokasyonlar
INSERT INTO public.locations (code, description) VALUES
('D1-A-04-02', 'Fren Reyonu'),
('D1-B-01-05', 'Filtre Reyonu'),
('B-02', 'Hızlı Tezgâh')
ON CONFLICT (code) DO NOTHING;

-- 2. Parçalar (Yeni Şemaya Uygun)
INSERT INTO public.parts (sku, oem_number, name, brand, barcode, purchase_price_eur, sale_price_try, stock_quantity, location_id)
SELECT 
    'HKN-FRN-001', '5Q0698151B', 'Ön Fren Balata Takımı', 'Bosch', '4047024847123', 25.00, 1150.00, 15, l.id
FROM public.locations l WHERE l.code = 'D1-A-04-02'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO public.parts (sku, oem_number, name, brand, barcode, purchase_price_eur, sale_price_try, stock_quantity, location_id)
SELECT 
    'HKN-FLT-004', '03N115562B', 'Yağ Filtresi', 'Mann-Filter', '4011558055622', 8.50, 340.00, 25, l.id
FROM public.locations l WHERE l.code = 'D1-B-01-05'
ON CONFLICT (sku) DO NOTHING;

-- 3. Müşteriler / Cariler
INSERT INTO public.customers (code, name, type, phone, tax_number, balance, credit_limit) VALUES
('CARI-001', 'Yılmaz Oto Servis (Ahmet Usta)', 'CUSTOMER', '0532 555 01 22', '1111111111', 14500.00, 50000.00),
('CARI-002', 'Özkan Kardeşler Mekanik', 'CUSTOMER', '0544 333 44 55', '2222222222', 8200.00, 30000.00)
ON CONFLICT (code) DO NOTHING;
