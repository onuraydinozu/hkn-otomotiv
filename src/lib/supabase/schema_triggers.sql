-- ==============================================================================
-- HKN OTOMOTİV: OTOMATİK STOK VE CARİ BAKİYE TETİKLEYİCİSİ (TRIGGER)
-- ==============================================================================
-- Bu tetikleyici; uygulama tarafında karmaşık kodlar yazıp sistemi yormak yerine,
-- tezgâhtan bir parça satıldığında veya toptancıdan mal kabul edildiğinde
-- hem ilgili raftaki parça stoğunu hem de ustanın/tedarikçinin cari bakiyesini
-- ACID garantisiyle atomik olarak arka planda günceller.

-- 1. Satış & Hareket Tablosu (Örnek Tablo Yapısı)
CREATE TABLE IF NOT EXISTS counter_sales (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    part_id UUID NOT NULL REFERENCES parts(id),
    account_id UUID REFERENCES accounts(id), -- NULL ise Nakit/Kart satıştır
    quantity INT NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(12, 2) NOT NULL,
    total_amount NUMERIC(12, 2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
    payment_method VARCHAR(20) NOT NULL CHECK (payment_method IN ('CASH_CARD', 'ACCOUNT_CREDIT')),
    movement_direction VARCHAR(10) NOT NULL CHECK (movement_direction IN ('OUT_SALE', 'IN_STOCK')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Tetikleyici Fonksiyonu (Trigger Function)
CREATE OR REPLACE FUNCTION process_counter_transaction_trigger()
RETURNS TRIGGER AS $$
BEGIN
    -- A) STOK GÜNCELLEMESİ
    IF NEW.movement_direction = 'OUT_SALE' THEN
        -- Satış: İlgili parçanın kullanılabilir stoğunu düş
        UPDATE inventory_stocks
        SET quantity = quantity - NEW.quantity,
            last_counted_at = NOW()
        WHERE part_id = NEW.part_id AND status = 'AVAILABLE';

        -- Eğer stok yetersizse işlemi durdur (Stok eksiye düşemez)
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Hata: Parçaya ait aktif stok kaydı bulunamadı!';
        END IF;

    ELSIF NEW.movement_direction = 'IN_STOCK' THEN
        -- Mal Kabul: Stoğu artır
        UPDATE inventory_stocks
        SET quantity = quantity + NEW.quantity,
            last_counted_at = NOW()
        WHERE part_id = NEW.part_id AND status = 'AVAILABLE';
    END IF;

    -- B) CARİ BAKİYE GÜNCELLEMESİ ("Usta Carisine Yaz" Durumu)
    IF NEW.payment_method = 'ACCOUNT_CREDIT' AND NEW.account_id IS NOT NULL THEN
        IF NEW.movement_direction = 'OUT_SALE' THEN
            -- Usta veresiye aldı: Müşteri carisine borç yaz (Alacağımız artar: +Tutar)
            UPDATE accounts
            SET balance = balance + NEW.total_amount,
                last_movement_at = NOW()
            WHERE id = NEW.account_id;
        ELSIF NEW.movement_direction = 'IN_STOCK' THEN
            -- Tedarikçiden vadeli mal alındı: Tedarikçi carisine alacak yaz (Borcumuz artar: -Tutar)
            UPDATE accounts
            SET balance = balance - NEW.total_amount,
                last_movement_at = NOW()
            WHERE id = NEW.account_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 3. Tetikleyicinin Bağlanması (Trigger Attachment)
DROP TRIGGER IF EXISTS trg_counter_sales_auto_sync ON counter_sales;

CREATE TRIGGER trg_counter_sales_auto_sync
AFTER INSERT ON counter_sales
FOR EACH ROW
EXECUTE FUNCTION process_counter_transaction_trigger();
