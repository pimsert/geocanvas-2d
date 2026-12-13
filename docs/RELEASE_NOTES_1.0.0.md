# Release Notes — ThaiGeo Studio v1.0.0

> **Version**: `1.0.0` (Promoted from verified RC `1.0.0-rc.1` `9bc37a4dbe671f49c485d8688d6426f7a4686e7c`; awaiting final SHA approval for Stage B2 merge & production deployment.)

## ภาษาไทย (Thai Summary)
**ThaiGeo Studio v1.0.0** เป็นซอฟต์แวร์เรขาคณิตพลวัต 2 มิติ พีชคณิต กราฟฟังก์ชัน และการส่งออกภาพวิชาการบนเว็บเบราว์เซอร์ที่พัฒนาขึ้นอย่างอิสระ รองรับภาษาไทยและภาษาอังกฤษครบถ้วน:
- **46 เครื่องมือเรขาคณิตและคณิตศาสตร์**, **41 ชนิดวัตถุ**, **36 คำสั่ง Command Bar**, **24 โครงงานตัวอย่างโต้ตอบได้**
- **ความถูกต้องทางคณิตศาสตร์**: Pure topological evaluator, fixed-slot intersection branch identity, scale-aware tolerances, ทดสอบผ่าน 1,060 seeded randomized scenarios
- **การจัดการโครงงาน**: บันทึกอัตโนมัติใน IndexedDB, กู้คืน Draft, ตรวจจับการแก้ไขหลายแท็บ และไฟล์สำรอง `.thaigeo`
- **การส่งออกภาพวิชาการ**: Standalone SVG, High-DPI PNG (`pHYs` DPI), Pure Vector ASCII PDF, Hybrid Publication PDF (เวกเตอร์ 100% + ป้ายไทย/LaTeX 300 DPI) และ TikZ/PGFPlots (`standalone_xelatex`, คอมไพล์ผ่าน 8/8 รูปด้วย `xelatex -no-shell-escape`)

## English Summary
**ThaiGeo Studio v1.0.0** is an independently engineered, browser-based 2D dynamic geometry, algebra, function plotting, and academic vector illustration studio:
- **46 tools**, **41 object kinds**, **36 Command Bar commands**, and **24 interactive demonstrations**.
- **Mathematical Engine**: Pure topological evaluator, unified DAG dependency graph, safe AST expression interpreter (zero `eval`), and 1,060 seeded randomized invariant scenarios.
- **Persistence**: Dexie IndexedDB project library, autosave, crash recovery, multi-tab conflict detection, and validated `.thaigeo` v1 backups.
- **Academic Export**: Standalone SVG, High-DPI PNG (`pHYs`), Pure Vector ASCII PDF, Hybrid Publication PDF, and verified TikZ/XeLaTeX.
