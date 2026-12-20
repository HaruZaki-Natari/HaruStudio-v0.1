# Haru Studio v0.1 — APK

APK สำหรับทดลองใช้ Haru Studio v0.1 บน Android โดยแพ็กเว็บแอปด้วย Capacitor WebView

## ดาวน์โหลด

- ไฟล์: `HaruStudio-v0.1.apk`
- เวอร์ชัน: `0.1` (`versionCode 1`)
- Android ขั้นต่ำ: Android 6.0 (API 23)

## สิ่งที่ทำได้

- ปั้นโมเดลด้วย primitive และ sculpt brushes พร้อม symmetry/undo
- จัดการ object, transform และ material
- ทำงานกับโครง R6/R15 และ keyframe animation
- export โมเดลเป็น glTF, OBJ และ MTL
- export animation เป็น `.rbxmx` KeyframeSequence สำหรับ Roblox

## ข้อจำกัดของ build นี้

- เป็น debug APK ที่ลงชื่อด้วย debug key สำหรับทดสอบ ไม่ใช่ build สำหรับ Play Store
- เป็น Capacitor WebView wrapper ไม่ใช่แอป native Java/Kotlin ที่เขียนใหม่ทั้งหมด
- บน Android ปุ่ม export จะเขียนไฟล์ชั่วคราวแล้วเปิด share sheet เพื่อให้บันทึกไปยัง Files หรือแอปอื่น
- ยังไม่มี cloud save, texture painting, UV editor หรือ import โมเดลจากภายนอก
- ควรทดสอบไฟล์ที่ export ใน Roblox Studio อีกครั้งก่อนใช้งานจริง

## ติดตั้ง

1. ดาวน์โหลด `HaruStudio-v0.1.apk`
2. เปิดไฟล์และอนุญาตติดตั้งจากแหล่งที่ไม่รู้จักหากระบบถาม
3. เปิดแอป Haru Studio

รีโปนี้เป็น private ดังนั้นต้องลงชื่อเข้าใช้ GitHub ที่มีสิทธิ์เข้าถึงก่อนดาวน์โหลด
