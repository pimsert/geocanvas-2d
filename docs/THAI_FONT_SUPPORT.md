# Thai Typography & Font Policy

- All text and mathematical annotations are normalized with Unicode **NFC** (`String.prototype.normalize('NFC')`) so Thai vowels and tone marks compose consistently across platforms.
- On-screen UI & SVG fallback stack: `"Sarabun", "Noto Sans Thai", "Leelawadee UI", "Tahoma", system-ui, sans-serif`.
- XeLaTeX export automatically detects Thai Unicode characters (`U+0E00–U+0E7F`), loads `fontspec`, enables `\XeTeXlinebreaklocale "th"`, and uses `\IfFontExistsTF{<Font>}{\setmainfont{<Font>}}{}` with presets for `Sarabun` (open font default), `TH Sarabun New` (user-installed), `Latin Modern Roman`, and `Euclid` (user-installed).
- Proprietary fonts are **never** bundled or redistributed in this repository.
