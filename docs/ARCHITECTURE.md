# Architecture: Haru Studio v0.1

## เป้าหมาย

v0.1 ต้องการพิสูจน์ pipeline ที่ตรวจสอบได้จริงก่อนขยายเป็นแอปขนาดใหญ่:

```text
primitive / sculpt
        ↓
bake เป็น world space
        ↓
validate
        ↓
glTF หรือ OBJ/MTL
        ↓
Roblox Studio 3D Importer
```

และอีกเส้นทางหนึ่ง:

```text
R6/R15 pose + keyframes
        ↓
validate ตาม rig
        ↓
KeyframeSequence .rbxmx
        ↓
AnimSaves + Animation Editor
```

แอปเป็น browser prototype ที่ใช้ Vite + Three.js เพื่อให้ทดสอบ interaction และ export ได้ทันที ส่วน Android native และ PWA packaging ยังอยู่ใน roadmap

## ชั้นของระบบ

### `src/lib`

เป็น core ที่ไม่ผูกกับ DOM และทดสอบได้ด้วย Node:

- `validate.js` — ตรวจ mesh ที่ bake แล้ว, normals, indices, degenerate triangle และสถิติ triangle/vertex
- `obj.js` — สร้าง OBJ/MTL จาก snapshot
- `gltf.js` — สร้าง glTF 2.0 แบบ embedded buffer
- `rigs.js` — นิยาม bone และ hierarchy ของ R6/R15
- `animation.js` — sample pose, แปลง Euler เป็น matrix, validate clip และสร้าง `KeyframeSequence` XML
- `sculpt.js` — logic ของ brush, symmetry และการแก้ vertex

การแยกส่วนนี้ออกมาทำให้ exporter ถูกทดสอบโดยไม่ต้องเปิด browser และลดโอกาสที่ UI จะเปลี่ยนข้อมูลก่อน export

### `src/app`

- `viewer.js` — Three.js scene, camera, selection, primitive creation, sculpt stroke, history และ snapshot
- `rig-view.js` — mannequin R6/R15, bone highlight และการอัปเดต pose
- `main.js` — ผูก UI, mode switching, inspector, outliner, animation timeline, modal, toast และ download

### UI

`index.html` และ `styles.css` เป็น UI แบบ vanilla ไม่มี framework เพื่อให้ prototype เบาและตรวจ layout ได้ตรง ๆ รองรับ desktop และมือถือด้วย media query, inspector drawer และ timeline dock

## Data flow ของโมเดล

1. ผู้ใช้สร้าง primitive หรือปั้นวัตถุ
2. `viewer` แก้ geometry ใน scene โดยตรง
3. เมื่อ export จะสร้าง snapshot ที่ bake transform และ geometry เป็น world space
4. `validateModel` ตรวจความพร้อม
5. `buildGltf` หรือ `buildObj` สร้างข้อความไฟล์
6. `downloadText` สร้าง Blob และดาวน์โหลดผ่าน anchor

การ bake เป็น world space ทำให้ไฟล์ที่ได้ไม่พึ่งพา hierarchy ของ scene แต่ก็หมายความว่า v0.1 ยังไม่ใช่ exporter ที่รักษา node hierarchy ซับซ้อน

## Data flow ของ animation

1. `rigs.js` ให้ bone catalog และ hierarchy ตาม R6/R15
2. UI เก็บ pose draft และ keyframe ต่อ clip
3. `samplePose` ใช้ interpolate ระหว่าง keyframe เพื่อ preview และ scrub
4. `validateClip` ตรวจชื่อ bone, เวลา และค่า pose
5. `buildKeyframeSequenceRbxmx` สร้าง XML `KeyframeSequence` พร้อม nested `Pose`
6. ดาวน์โหลดเป็น `.rbxmx`

R6 กับ R15 ถูกแยกตั้งแต่ bone catalog จนถึงปุ่ม export เพื่อไม่ให้เกิดไฟล์ที่ชื่อ bone ปนกัน

## การทดสอบ

`npm test` รัน `node --test` กับ:

- `tests/export.test.js` — OBJ/MTL, glTF, buffer/accessor และ validation
- `tests/sculpt.test.js` — brush, symmetry, grab และ smooth
- `tests/animation.test.js` — ชื่อ R6, validation, XML และการ interpolate pose

การทดสอบเหล่านี้ครอบคลุม core ของ exporter แต่ไม่ได้แทนการทดสอบ import ใน Roblox Studio ทุกเวอร์ชัน จึงต้องตรวจไฟล์จริงใน Studio ก่อนใช้งาน production

## สิ่งที่ยังไม่ทำ

- texture painting, UV editor และ external model import
- VFX, cloud save และ project persistence
- Android native และ PWA packaging
- IK/constraint/curve editor
- การรักษา node hierarchy จาก scene ต้นทางอย่างสมบูรณ์

ดูรายละเอียดการ import ได้ที่ [Roblox pipeline](ROBLOX-PIPELINE.md) และดูเหตุผลที่เขียน core ใหม่ได้ที่ [Audit 3.0.1](AUDIT-3.0.1.md)
