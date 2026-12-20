# Audit: HaruStudio 3.0.1

## ขอบเขต

ตรวจ repo เก่าที่ [HaruZaki-Natari/HaruStudio](https://github.com/HaruZaki-Natari/HaruStudio) เพื่อแยกว่าอะไรควรเก็บไว้และอะไรต้องเขียนใหม่สำหรับ v0.1 โดยเน้นเส้นทางที่ผู้ใช้ต้องการจริง: ปั้นโมเดล 3D, export ไป Roblox Studio และทำ animation ของ Roblox

โค้ดหลักของ 3.0.1 เป็นแอป Rust ที่ใช้ eframe/egui และ glow/OpenGL ES สำหรับ Android ขณะที่ `docs/SPEC.md` อธิบายสถาปัตยกรรม Unity 6 จึงมีความไม่สอดคล้องระหว่างเอกสารกับ implementation ตั้งแต่ระดับโครงสร้าง

## สิ่งที่พบ

### 1. Model `.rbxmx` ไม่ได้พา geometry ที่ปั้นไปด้วย

ตัว export โมเดลใน `src/roblox.rs` สร้าง `Part` ทุกชิ้นโดยใช้ขนาด `scale * 2` และ CFrame แบบ identity ไม่ได้อ่านขอบเขต mesh จริง ไม่ได้ใช้ rotation ของ object และไม่ได้ bake modifier หรือ sculpted vertices ลงไป

ผลคือไฟล์ `.rbxmx` ที่ได้เป็นกล่อง primitive ไม่ใช่โมเดลที่ผู้ใช้ปั้น และไม่มีเส้นทาง `MeshPart` ที่จะพา geometry จริงเข้า Roblox ได้อย่างถูกต้อง

### 2. Animation ใช้ชื่อ bone ไม่ตรงกับ rig

ตัว export animation สร้าง pose ชุดเดียวสำหรับทุก rig และใช้ชื่ออย่าง `LeftUpperArm`, `RightUpperArm`, `UpperTorso` ซึ่งไม่ตรงกับชื่อ R6 ที่ Roblox ใช้ เช่น `Left Arm`, `Right Arm`, `Torso` อีกทั้งไม่มี logic แยก R6 กับ R15 อย่างชัดเจน

เมื่อนำไปใช้กับ rig จริง การโหลดอาจล้มเหลว หรือท่าที่ได้ไม่ตรงกับ rig เป้าหมาย ดังนั้น v0.1 จึงต้องมี bone catalog แยกตาม rig และตรวจชื่อก่อนสร้าง XML

### 3. glTF/OBJ ยังเป็น exporter ระดับพื้นฐาน

ตัว glTF เก็บ POSITION, NORMAL, INDICES และ material แบบ embedded buffer ได้ แต่สร้าง vertex ซ้ำต่อ triangle และยังไม่มี UV หรือ node transform hierarchy ที่ครบสำหรับ pipeline ซับซ้อน

ตัว validator เก่าตรวจหลัก ๆ แค่ triangle count และ VFX overdraw ไม่ได้ตรวจ normals, index, degenerate triangle หรือความพร้อมของ mesh อย่างที่ v0.1 ต้องการ

### 4. เอกสารกับโค้ดไม่ตรงกัน

`docs/SPEC.md` วางแผนด้วย Unity 6, Burst, Jobs และ glTFast แต่โค้ดจริงเป็น Rust/egui/OpenGL ES ทำให้รายละเอียด performance, module structure และ export pipeline ในเอกสารไม่สามารถใช้เป็นข้ออ้างถึงพฤติกรรมจริงของแอปได้

### 5. ระบบเสริมยังไม่ครบตามขอบเขตที่ประกาศ

มีโครง storage, MCP และ VFX อยู่บ้าง แต่ยังไม่ครบตามสิ่งที่ SPEC ประกาศ และไม่ใช่ส่วนที่ทำให้ pipeline ปั้น → export → import สำเร็จ จึงไม่ควรนำมาเป็นแกนของ v0.1 ก่อน core export นิ่ง

## สิ่งที่ควรเก็บไว้

- แนวคิดการรวม object workspace, sculpt workspace และ animation workspace ไว้ในแอปเดียว
- ชุด brush ที่ผู้ใช้คุ้นเคย และแนวคิด symmetry/undo
- การแยก R6 กับ R15 ในระดับแนวคิด แม้ implementation เก่าจะยังไม่ถูกต้อง
- แนวคิด VFX preset, ธีม และ mascot ซึ่งเป็นเอกลักษณ์ของ HaruStudio แต่ v0.1 เลื่อน VFX ออกไปก่อน
- เป้าหมาย Roblox-first ที่ต้องการไฟล์ซึ่งนำเข้า Studio ได้จริง ไม่ใช่แค่ preview สวย

## การตัดสินใจสำหรับ v0.1

v0.1 เลือกทำเป็นเว็บแอป mobile-first ด้วย Vite + Three.js เพื่อให้รันและตรวจ export ได้ทันที โดยยังเก็บ Android native ไว้ใน roadmap หลังจาก core นิ่ง

หลักการสำคัญ:

1. แยก model export ออกจาก animation export อย่างชัดเจน
2. ใช้ glTF/OBJ สำหรับ geometry เพราะ Roblox 3D Importer รองรับไฟล์เหล่านี้
3. ใช้ `.rbxmx` เฉพาะ `KeyframeSequence` สำหรับ animation ไม่แกล้งสร้าง MeshPart ปลอม
4. ใช้ชื่อ bone R6/R15 ที่ถูกต้องและมี validation ก่อน export
5. เขียน exporter เป็น pure module พร้อม unit tests เพื่อป้องกัน regression
6. แสดงข้อจำกัดในแอปและเอกสาร แทนการบอกว่าครบทุก pipeline

## อ้างอิง

- [HaruStudio 3.0.1 repository](https://github.com/HaruZaki-Natari/HaruStudio)
- [Roblox 3D Importer](https://create.roblox.com/docs/en-us/art/modeling/3d-importer.md)
- [Roblox Studio Importer](https://create.roblox.com/docs/en-us/studio/importer)
- [KeyframeSequence](https://create.roblox.com/docs/en-us/reference/engine/classes/KeyframeSequence)
- [Sharing animations](https://create.roblox.com/docs/education/build-it-play-it-island-of-move/sharing-animations.md)
