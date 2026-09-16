-- ==============================================================================
-- HKN OTOMOTİV: PERSONEL TAKİP & YÜZ TANIMA / CİHAZ KİLİDİ GÜNCELLEMESİ
-- ==============================================================================

-- 1. Cihaz Kilidi (Her hesaba tek telefon)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS device_id TEXT;

-- 2. Yoklama Tablosuna Günlük Kayıt ve Selfie Sütunları
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS work_date DATE DEFAULT CURRENT_DATE;
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS check_in_photo TEXT;
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS check_out_photo TEXT;

-- 3. Bir personelin günde sadece 1 aktif kayıt satırı olmasını garantile
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'unique_user_date') THEN
        ALTER TABLE public.attendance ADD CONSTRAINT unique_user_date UNIQUE (user_id, work_date);
    END IF;
END $$;

-- 4. Supabase Storage Bucket (Selfie Fotoğrafları İçin)
INSERT INTO storage.buckets (id, name, public) VALUES ('attendance_photos', 'attendance_photos', true) ON CONFLICT DO NOTHING;

-- 5. Storage RLS Politikaları (Anon/Authenticated erişimi için)
CREATE POLICY "Public Read Attendance Photos" ON storage.objects FOR SELECT USING (bucket_id = 'attendance_photos');
CREATE POLICY "Public Insert Attendance Photos" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'attendance_photos');
