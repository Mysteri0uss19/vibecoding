# JobSnap

JobSnap รวบรวมประกาศงานในจังหวัดสงขลา ผู้ใช้เข้าสู่ระบบเพื่ออัปโหลดภาพ ระบบอ่านข้อมูลด้วย Gemini ให้ตรวจทานก่อนส่งเข้าคิว และผู้ดูแลอนุมัติก่อนแสดงต่อสาธารณะ

## ความต้องการ

- Node.js 20 ขึ้นไป และ npm
- โปรเจกต์ Supabase
- Gemini API key และชื่อโมเดลที่บัญชีของคุณเปิดใช้
- บัญชี Vercel เมื่อต้องการ deploy

## ตั้งค่า Supabase

1. สร้างโปรเจกต์ Supabase และเก็บ URL กับ publishable/anon key จากหน้า Project Settings → API (หรือปุ่ม Connect) ไว้สำหรับค่าตัวแปรในเครื่องและ Vercel
2. เปิด SQL Editor แล้วรันไฟล์ใน `supabase/migrations` ตามลำดับชื่อ `001` ถึง `007` ทีละไฟล์ โดยรันแต่ละไฟล์ให้สำเร็จก่อนเริ่มไฟล์ถัดไป
3. ตรวจว่า Storage มี bucket `job-images` แบบ private และ Authentication เปิด Email/Password ไว้
4. สมัครบัญชีผ่านหน้าเว็บ `/login`. หลังสมัครแล้ว ให้หา UUID ของบัญชีนั้นใน Authentication → Users แล้วตั้งให้เป็นแอดมินใน SQL Editor:

   ```sql
   update public.profiles
   set role = 'admin', updated_at = now()
   where id = 'ใส่-UUID-บัญชีที่สมัคร'::uuid;
   ```

   ตรวจผลด้วย `select id, role from public.profiles where id = 'ใส่-UUID-บัญชีที่สมัคร'::uuid;`. จำกัดสิทธิ์แอดมินไว้เฉพาะบัญชีที่เชื่อถือได้ แอดมินจัดการสิทธิ์เจ้าหน้าที่รายบัญชีได้ที่ `/admin/team`
5. ถ้าจะเปิด Google Login ให้ตั้ง Provider ใน Authentication → Providers → Google และเพิ่ม Client ID/Secret จาก Google Cloud ตามที่ Supabase ขอ จากนั้นกำหนด Site URL และ Redirect URLs ใน Authentication → URL Configuration ให้ครอบคลุม URL ในเครื่องและโดเมนจริงของเว็บ
6. ถ้าต้องการให้ยืนยันอีเมลหรือรีเซ็ตรหัสผ่านได้ ให้ตั้งค่า SMTP ใน Supabase Auth; ตรวจสอบ redirect URL ของเว็บใน URL Configuration ด้วย

## ตั้งค่ารันในเครื่อง

คัดลอก `.env.example` เป็น `.env.local` แล้วกรอกค่าจาก Supabase และ Google Gemini ในเครื่องของคุณ:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
GEMINI_API_KEY=
GEMINI_MODEL=
```

`NEXT_PUBLIC_SUPABASE_URL` และ `NEXT_PUBLIC_SUPABASE_ANON_KEY` ใช้เชื่อมต่อ Supabase จากเบราว์เซอร์ โดย RLS เป็นตัวควบคุมสิทธิ์ข้อมูล ส่วน `SUPABASE_SERVICE_ROLE_KEY` ใช้เฉพาะฝั่งเซิร์ฟเวอร์สร้าง signed URL สำหรับภาพที่เก็บ private และ `GEMINI_API_KEY` ใช้เฉพาะฝั่งเซิร์ฟเวอร์อ่านภาพ ห้ามตั้งสองค่านี้ด้วยคำนำหน้า `NEXT_PUBLIC_` หรือเผยแพร่ในแชต/ซอร์สโค้ด

ติดตั้งและเปิดเว็บ:

```powershell
npm install
npm run dev
```

เปิด `http://localhost:3000`. ปุ่มแชร์ประกาศจะพาไปหน้าเข้าสู่ระบบเมื่อยังไม่ได้ล็อกอิน

## คำสั่งตรวจสอบ

```powershell
npm run lint
npm run typecheck
npm run test
npm run build
```

ชุดทดสอบการอ่านภาพใช้ mock Gemini จึงไม่เรียก API จริง การทดสอบกับบริการจริงต้องตั้งค่า Supabase และ Gemini ก่อน แล้วลองล็อกอิน อัปโหลดภาพที่ได้รับอนุญาต ตรวจผลการอ่าน ส่งประกาศ และตรวจรายการในหน้าแอดมิน

## Deploy บน Vercel

1. push โปรเจกต์ขึ้น Git provider แล้ว Import repository ใน Vercel (หรือเชื่อม repo จากหน้า Vercel)
2. เพิ่ม environment variables ทั้งห้ารายการด้านบนใน Project Settings → Environment Variables สำหรับ Development, Preview และ Production ตามที่ต้องการ โดยตั้ง key ลับไว้ฝั่งเซิร์ฟเวอร์เท่านั้น
3. ตั้ง Supabase Authentication → URL Configuration: Site URL เป็นโดเมน Production และเพิ่ม callback URL `https://<โดเมนของคุณ>/auth/callback` รวมถึงโดเมน Preview ที่จะใช้ทดสอบ
4. Deploy แล้วลองหน้าแรก, Login, อัปโหลด/อ่านข้อความ และตรวจหน้า Admin ด้วยบัญชีแอดมิน
5. เมื่อเปลี่ยน environment variables ให้สั่ง redeploy เพื่อให้ deployment ใหม่อ่านค่า

## ขอบเขตความปลอดภัย

- ภาพงานเก็บใน bucket private; Storage จำกัด JPG/PNG/WebP และ 10 MB พร้อม policy ให้ผู้ใช้เข้าถึงไฟล์ในโฟลเดอร์ UUID ของตนเอง
- RLS อนุญาตให้สาธารณะอ่านประกาศที่อนุมัติแล้วเท่านั้น ผู้ใช้ที่ล็อกอินสร้างได้เฉพาะประกาศ pending ของตัวเอง และแอดมินได้รับการตรวจ role ฝั่งเซิร์ฟเวอร์และฐานข้อมูล
- แอดมินจัดการสิทธิ์เจ้าหน้าที่ได้ที่ `/admin/team`; เจ้าหน้าที่ที่เปิด `can_review_jobs` เห็นและแก้ได้เฉพาะประกาศรอตรวจ ส่วนแอดมินจัดการทุกสถานะและสิทธิ์ผู้ใช้ได้
- API อ่านภาพรับ path เท่านั้น ตรวจ session, path, ขนาด, MIME จากเนื้อหาไฟล์ และจำกัดการเรียกต่อผู้ใช้ตาม migration 002
- รหัส Gemini และ service role ไม่ใช้ใน client code; มีเพียง URL และ anon/publishable key ของ Supabase ที่อยู่ในตัวแปร `NEXT_PUBLIC_`
- หน้ารายละเอียดเปิดลิงก์ต้นทางเฉพาะ URL แบบ HTTP/HTTPS

ก่อนเปิดใช้จริง ให้ตรวจ RLS/Storage Policies บนโปรเจกต์ Supabase ที่ deploy และทดสอบการ login, OAuth redirect, upload และการอ่าน Gemini กับบริการจริงอีกครั้ง
