# Haru Studio v0.1

สตูดิโอ 3D แบบ mobile-first สำหรับปั้นโมเดลและทำ animation ให้พร้อมนำเข้า Roblox Studio โดยสร้าง core ใหม่จากบทเรียนของ [HaruStudio 3.0.1](https://github.com/HaruZaki-Natari/HaruStudio)

> สถานะ: v0.1 เป็น browser prototype ที่รันได้จริงในแท็บ และมี APK wrapper สำหรับ Android ผ่าน Capacitor ยังไม่ใช่ Android native และยังไม่มีระบบโปรเจกต์ถาวร งานในแท็บจะหายเมื่อรีเฟรช

## ดาวน์โหลด APK

ดาวน์โหลดได้จาก [GitHub Release v0.1](https://github.com/HaruZaki-Natari/HaruStudio-v0.1/releases/tag/v0.1) ไฟล์ `HaruStudio-v0.1.apk` เป็น debug build สำหรับทดสอบ ไม่ใช่ build สำหรับ Play Store และต้องล็อกอิน GitHub ที่มีสิทธิ์เข้าถึง private repo นี้

## สิ่งที่ทำได้

- สร้าง primitive ได้แก่ Sculpt Orb, Sphere, Box, Cylinder, Cone, Torus และ Plane
- ปั้นด้วย brush 6 แบบ: Clay, Smooth, Grab, Inflate, Crease และ Flatten พร้อม symmetry X และ undo
- แก้ position, rotation, scale, สี, roughness และ metalness ผ่าน inspector
- เลือกวัตถุจาก viewport หรือ outliner และ bake โมเดลเป็น world space ก่อน export
- ตั้งท่า animation บน rig R6 หรือ R15 พร้อม keyframe, scrub, playback และ bone selection
- export โมเดลเป็น `.gltf` แบบ embedded buffer หรือ `.obj` พร้อม `.mtl`
- export animation เป็น `.rbxmx` แบบ `KeyframeSequence` สำหรับ R6/R15
- มี validation เตือน triangle count, normals, index และ degenerate triangle ก่อน export
- หน้าจอรองรับ desktop และมือถือ พร้อม inspector drawer และ timeline dock

## เริ่มใช้งาน

ต้องใช้ Node.js 20.19 ขึ้นไป

```bash
npm ci
npm run dev
```

เปิด URL ที่ Vite แสดง เช่น `http://localhost:5173`

คำสั่งอื่น:

```bash
npm test          # unit tests ของ exporter, rig และ sculpt
npm run build     # production build ไปที่ dist/
npm run preview   # preview build
```

## Roblox pipeline

### โมเดล

1. ปั้นหรือประกอบโมเดลในโหมด `โมเดล` หรือ `ปั้น`
2. กด `Export` แล้วเลือก `glTF 2.0` หรือ `Wavefront OBJ`
3. เปิด Roblox Studio แล้วใช้ 3D Importer กับไฟล์ `.gltf` หรือ `.obj`
4. ตรวจ scale, orientation และ hierarchy ก่อนใช้งานจริง

แนะนำ glTF สำหรับงานที่มีหลายวัตถุและต้องการ normals/material มากกว่า เพราะเก็บข้อมูลไว้ในไฟล์เดียว ส่วน OBJ/MTL เหมาะกับ pipeline ภายนอกที่ต้องการไฟล์แยก ดูขั้นตอนและข้อควรระวังได้ที่ [Roblox 3D Importer](https://create.roblox.com/docs/en-us/art/modeling/3d-importer.md)

### Animation

1. เลือกโหมด `อนิเมชัน` แล้วเลือก R6 หรือ R15 ให้ตรงกับ rig ปลายทาง
2. เลือก bone และตั้งค่า X/Y/Z จากนั้นเพิ่ม keyframe
3. กด export animation เป็น `.rbxmx`
4. วางไฟล์ใน `AnimSaves` ของ rig ใน Roblox Studio
5. เปิด Animation Editor แล้วโหลด clip เพื่อตรวจท่าอีกครั้ง

ไฟล์ animation ที่แอปสร้างเป็น `KeyframeSequence` ไม่ใช่โมเดล `.rbxmx` จึงต้องใช้ผ่าน Animation Editor ตาม [คู่มือ KeyframeSequence](https://create.roblox.com/docs/en-us/reference/engine/classes/KeyframeSequence) และ [คู่มือการแชร์ animation](https://create.roblox.com/docs/education/build-it-play-it-island-of-move/sharing-animations.md)

## โครงสร้างโปรเจกต์

```text
src/
  lib/        exporter, validation, rig definitions และ animation sampling
  app/        Three.js viewer, rig view และตัวควบคุม UI
tests/        unit tests ของ core
docs/         audit, pipeline และ architecture
```

Core export ไม่ผูกกับ DOM เพื่อให้ทดสอบแยกได้ ส่วน UI เป็น vanilla JavaScript + Three.js ไม่มี framework เพิ่ม

## ข้อจำกัดของ v0.1

- ยังไม่มี texture painting, UV editor หรือ import โมเดลจากภายนอก
- ยังไม่มี VFX, cloud save หรือระบบโปรเจกต์ถาวร
- APK เป็น Capacitor WebView wrapper ไม่ใช่ Android native; PWA packaging และ native modules อยู่ใน roadmap
- บน Android ปุ่ม export จะเปิด share sheet เพื่อบันทึกไฟล์ ไม่ได้ดาวน์โหลดลงโฟลเดอร์ Downloads โดยตรง
- animation ต้องใช้ rig ให้ตรงกับ R6/R15 และควรตรวจใน Roblox อีกครั้ง
- ยังไม่มี IK, constraint หรือ curve editor
- mesh ที่เกิน 20,000 triangles ต่อชิ้นควรแบ่งก่อนใช้เป็น MeshPart; ตัวเลขนี้เป็น guardrail ของแอป ไม่ใช่การรับประกันว่า Roblox จะรับทุกกรณี
- OBJ/MTL อาจไม่ส่ง material เข้า Roblox ตามที่เห็นใน viewport ควรใช้ glTF เมื่อ material สำคัญ

## เอกสาร

- [Audit ของ HaruStudio 3.0.1](docs/AUDIT-3.0.1.md)
- [Roblox export/import pipeline](docs/ROBLOX-PIPELINE.md)
- [Architecture ของ v0.1](docs/ARCHITECTURE.md)

## ที่มา

โปรเจกต์นี้ยกแนวคิดการปั้น, R6/R15 workspace และทิศทาง Roblox-first มาจาก HaruStudio 3.0.1 แต่เขียน core export และโครงสร้างใหม่เพื่อไม่ให้เกิดไฟล์ที่ Roblox เปิดไม่ได้
