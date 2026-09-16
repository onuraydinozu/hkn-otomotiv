## 1. Hesap Askıya Alma (Dondurma) ve Silme Kontrolleri
- `SystemUser` tipine `is_suspended` eklenecek.
- Yönetici paneline (Kullanıcılar) hesabı "Dondur/Aktif Et" butonu eklenecek.
- Giriş (Login) ekranında, hesabı dondurulan kişi giriş yapmaya çalışırsa kırmızı hata verecek ("Hesabınız yöneticiniz tarafından askıya alınmıştır").
- Kullanıcı silindiğinde veya hesabı anlık olarak dondurulduğunda, içeride aktif geziyorsa sistem bunu `layout.tsx` üzerinden algılayıp onu anında sistemden atacak (Zorunlu Çıkış).
- Yoklama çekim ekranında dondurulmuş personelin işlemi reddedilecek.

## 2. Yönetici İzin Sorunlarının Kökten Çözümü
- Şu an yetkiler sadece girişte Cookie'ye yazılıyordu. Yönetici yetkiyi değiştirse bile personel çıkış-giriş yapana kadar eski yetkiyle devam ediyordu.
- `layout.tsx` içerisine "Canlı Yetki Doğrulama" (Live Permission Validation) eklenecek. Her sayfa değişiminde LocalStorage'daki güncel yetkilere bakılacak, yetkisi alınan sayfa anında gizlenecek.

## 3. QR Kod Görünmezlik / Çalışmama Sorunu
- Dış API kaynaklı engellemelere karşı, Yönetici Yoklama panelindeki QR kodunu daha belirgin, %100 her ağda açılacak stabil bir yapıya (veya doğrudan sayfa içine) alacağız.
- Personel QR kodu okuturken yaşanabilecek herhangi bir veri uyuşmazlığına karşı ekstra doğrulama koyacağız.

## 4. Veri Entegrasyon Sorunları
- RLS'i devre dışı bıraktık, veritabanı yazma sorunları çözüldü. Ancak Tezgâh (Faz 3) ekranından gelen stok düşümlerinin, "İşlemler (Transactions)" tablosuna düzgün aktarılması ve sepet entegrasyonu kontrol edilecek.
