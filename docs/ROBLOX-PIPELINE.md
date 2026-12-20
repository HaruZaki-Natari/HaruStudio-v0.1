# Roblox Export และ Import Pipeline

เอกสารนี้อธิบายไฟล์ที่ Haru Studio v0.1 สร้าง และวิธีนำไปใช้ใน Roblox Studio โดยไม่ถือว่าไฟล์จะ import อัตโนมัติ

## สรุปเส้นทางไฟล์

| สิ่งที่ต้องการ | ไฟล์จากแอป | วิธีใช้ใน Roblox Studio |
| --- | --- | --- |
| โมเดลพร้อม material และ normals | `.gltf` แบบ embedded buffer | 3D Importer |
| โมเดล geometry สำหรับ pipeline อื่น | `.obj` + `.mtl` | 3D Importer หรือเครื่องมือภายนอก |
| animation R6 | `haru-r6-*.rbxmx` | วางใน `AnimSaves` แล้วโหลดด้วย Animation Editor |
| animation R15 | `haru-r15-*.rbxmx` | วางใน `AnimSaves` แล้วโหลดด้วย Animation Editor |

## Model

### glTF 2.0

glTF เป็นเส้นทางที่แนะนำเมื่อต้องการ geometry หลายวัตถุ วัสดุ และ normals ในไฟล์เดียว แอปสร้าง `.gltf` ที่มี binary buffer ฝังอยู่ในไฟล์ จึงไม่ต้องส่งไฟล์ `.bin` แยก

ขั้นตอน:

1. ในโหมด `โมเดล` หรือ `ปั้น` ตรวจว่าวัตถุที่ต้องการ export ไม่ได้ถูกซ่อน
2. กด `Export` แล้วเลือก `glTF 2.0`
3. เปิด Roblox Studio ไปที่ 3D Importer
4. เลือกไฟล์ `.gltf`
5. ตรวจ scale, orientation และ hierarchy ในหน้าต่าง import ก่อนยืนยัน

Roblox ระบุว่า 3D Importer รองรับ `.fbx`, `.gltf` และ `.obj` ตาม [คู่มือ 3D Importer](https://create.roblox.com/docs/en-us/art/modeling/3d-importer.md) และมีรายละเอียดเกี่ยวกับ glTF hierarchy ใน [คู่มือ Studio Importer](https://create.roblox.com/docs/en-us/studio/importer)

### OBJ และ MTL

OBJ เหมาะเมื่อปลายทางต้องการ geometry แบบมาตรฐานหรือเครื่องมือที่รับ OBJ อยู่แล้ว แอปแยกปุ่ม `.OBJ` และ `.MTL` เพื่อให้เลือกดาวน์โหลดได้ตามต้องการ

ข้อควรระวัง: การที่ Haru Studio สร้าง MTL ไม่ได้แปลว่า Roblox 3D Importer จะนำ material จาก MTL เข้า Studio เหมือนใน viewport หาก material สำคัญ ให้ใช้ glTF เป็นหลักและตรวจสี/วัสดุใน Studio อีกครั้ง

## Animation

ไฟล์ animation ของ v0.1 เป็น Roblox `KeyframeSequence` ในรูปแบบ `.rbxmx` ไม่ใช่โมเดล `.rbxmx` และไม่ใช่ไฟล์ animation ที่ upload ขึ้น cloud ให้อัตโนมัติ

ขั้นตอน:

1. เปิดโหมด `อนิเมชัน`
2. เลือก `R6` หรือ `R15` ให้ตรงกับ rig ปลายทาง
3. เลือก bone ตั้งค่า X/Y/Z และเพิ่ม keyframe ตามเวลาที่ต้องการ
4. ตรวจชื่อ clip และความยาว
5. กด export เป็น `.rbxmx` สำหรับ rig นั้น
6. ใน Roblox Studio วางไฟล์ใน `AnimSaves` ของ rig
7. เปิด Animation Editor แล้วโหลด clip เพื่อตรวจท่าอีกครั้ง

R6 และ R15 ใช้ชื่อ bone คนละชุด แอปจึงแยกปุ่ม export และตรวจ clip ต่อ rig ถ้าเลือกผิด rig ท่าที่ได้จะไม่ตรงกับต้นทาง ศึกษาโครงสร้างไฟล์ได้ที่ [KeyframeSequence](https://create.roblox.com/docs/en-us/reference/engine/classes/KeyframeSequence) และ [Keyframe](https://create.roblox.com/docs/en-us/reference/engine/classes/Keyframe) ส่วนขั้นตอนการแชร์ animation อยู่ใน [คู่มือ Sharing animations](https://create.roblox.com/docs/education/build-it-play-it-island-of-move/sharing-animations.md)

## Validation และข้อจำกัด

ก่อน export แอปจะตรวจ:

- จำนวน triangle และ vertex
- normals ที่หายไปหรือยาวผิดปกติ
- index ที่อยู่นอกช่วง
- degenerate triangle
- ความพร้อมของ clip และชื่อ bone ตาม rig

แนวทางปฏิบัติ:

- แยก mesh ที่ใหญ่เกิน 20,000 triangles ต่อชิ้นก่อนใช้เป็น MeshPart; ค่านี้เป็น guardrail ของ v0.1 ไม่ใช่การรับประกันว่า Roblox จะ import ทุกกรณี
- ตรวจ scale และ orientation ใน Studio เพราะ importer อาจตีความแกนหรือหน่วยต่างจาก preview
- animation ต้องใช้ rig ให้ตรงกับ R6/R15 และควรตรวจใน Animation Editor ก่อนใช้งานจริง
- v0.1 ยังไม่มี UV editor หรือ texture painting ดังนั้น material ที่ export ได้จึงเป็นสีและค่า roughness/metalness พื้นฐาน
- หาก viewport ว่าง ให้ตรวจว่ามีวัตถุใน outliner และยังไม่ได้ซ่อนวัตถุนั้น

## References

- [Roblox 3D Importer](https://create.roblox.com/docs/en-us/art/modeling/3d-importer.md)
- [Roblox Studio Importer](https://create.roblox.com/docs/en-us/studio/importer)
- [KeyframeSequence](https://create.roblox.com/docs/en-us/reference/engine/classes/KeyframeSequence)
- [Keyframe](https://create.roblox.com/docs/en-us/reference/engine/classes/Keyframe)
- [Sharing animations](https://create.roblox.com/docs/education/build-it-play-it-island-of-move/sharing-animations.md)
